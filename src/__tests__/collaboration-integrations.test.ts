import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  decryptCredentials,
  encryptCredentials,
  generateOpaqueToken,
  hashToken,
  maskSecret,
  verifyHmacSha256,
} from "@/modules/integrations/crypto";
import {
  InboundEmailPayloadSchema,
  normalizeInboundEmail,
  parseEmailSender,
  sanitizeAttachments,
  verifyEmailWebhookSignature,
} from "@/modules/integrations/email";
import {
  extractWhatsAppMessages,
  isWithinWhatsAppReplyWindow,
  normalizePhoneE164,
  verifyWhatsAppChallenge,
  verifyWhatsAppSignature,
  WhatsAppWebhookPayloadSchema,
} from "@/modules/integrations/whatsapp";
import { buildNotificationRows } from "@/modules/notifications/service";
import { canManageMemberRole, isInvitationUsable } from "@/modules/team/service";

describe("Team Management, RBAC & Invitations", () => {
  it("prevents privilege escalation and last-owner demotion", () => {
    // Admin cannot promote self or another user to owner
    expect(
      canManageMemberRole({
        actorRole: "admin",
        targetCurrentRole: "member",
        targetNewRole: "owner",
        remainingOwnersCount: 1,
      }).allowed
    ).toBe(false);

    // Admin cannot demote an owner
    expect(
      canManageMemberRole({
        actorRole: "admin",
        targetCurrentRole: "owner",
        targetNewRole: "viewer",
        remainingOwnersCount: 1,
      }).allowed
    ).toBe(false);

    // Owner cannot demote the last remaining owner
    expect(
      canManageMemberRole({
        actorRole: "owner",
        targetCurrentRole: "owner",
        targetNewRole: "admin",
        remainingOwnersCount: 0,
      }).allowed
    ).toBe(false);

    // Manager cannot edit roles
    expect(
      canManageMemberRole({
        actorRole: "manager",
        targetCurrentRole: "viewer",
        targetNewRole: "member",
        remainingOwnersCount: 1,
      }).allowed
    ).toBe(false);

    // Owner can safely promote a member to manager
    expect(
      canManageMemberRole({
        actorRole: "owner",
        targetCurrentRole: "member",
        targetNewRole: "manager",
        remainingOwnersCount: 0,
      }).allowed
    ).toBe(true);
  });

  it("hashes invitation tokens and blocks expired or revoked invites", () => {
    const { rawToken, tokenHash } = generateOpaqueToken();
    expect(rawToken.length).toBeGreaterThanOrEqual(24);
    expect(tokenHash).toBe(hashToken(rawToken));
    expect(tokenHash).not.toBe(rawToken);

    expect(
      isInvitationUsable({
        status: "pending",
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      }).usable
    ).toBe(true);
    expect(
      isInvitationUsable({
        status: "pending",
        expires_at: new Date(Date.now() - 60_000).toISOString(),
      }).usable
    ).toBe(false);
    expect(
      isInvitationUsable({
        status: "revoked",
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      }).usable
    ).toBe(false);
  });
});

describe("Integration Credential Encryption & Webhook Signatures", () => {
  it("encrypts/decrypts credentials with AES-256-GCM and rejects tampered ciphertext", () => {
    const key = crypto.randomBytes(32);
    const secretPayload = {
      webhookSecret: "whsec_sandbox_123456",
      accessToken: "EAAGm0PX4ZCps_TEST_TOKEN",
    };

    const packed = encryptCredentials(secretPayload, key);
    expect(packed.toString("utf8")).not.toContain("EAAGm0PX4ZCps");
    expect(decryptCredentials(packed, key)).toEqual(secretPayload);

    // Flip a byte -> GCM auth tag verification must fail
    const tampered = Buffer.from(packed);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => decryptCredentials(tampered, key)).toThrow();

    expect(maskSecret("EAAGm0PX4ZCps_TEST_1234")).toBe("••••1234");
  });

  it("verifies HMAC-SHA256 webhook signatures in constant time", () => {
    const body = JSON.stringify({ hello: "world" });
    const secret = "test-secret-key";
    const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");

    expect(
      verifyHmacSha256({
        rawBody: body,
        secret,
        signatureHeader: `sha256=${sig}`,
        prefix: "sha256=",
      })
    ).toBe(true);
    expect(
      verifyHmacSha256({
        rawBody: body,
        secret,
        signatureHeader: `sha256=${"0".repeat(sig.length)}`,
        prefix: "sha256=",
      })
    ).toBe(false);
  });
});

describe("Email Integration — verification, threading & safe attachments", () => {
  it("normalizes email sender, preserves thread IDs, and verifies HMAC signature", () => {
    const parsed = parseEmailSender('"Maya Lin" <Maya@Acme.com>');
    expect(parsed).toEqual({ email: "maya@acme.com", name: "Maya Lin" });

    const payload = InboundEmailPayloadSchema.parse({
      eventId: "evt_001",
      messageId: "<msg-2@acme.com>",
      from: '"Maya Lin" <maya@acme.com>',
      subject: "Re: Onboarding Redesign",
      textBody: "Budget is capped at $20,000 fixed.",
      inReplyTo: "<msg-1@acme.com>",
      references: ["<msg-0@acme.com>"],
      attachments: [
        { filename: "brief.pdf", contentType: "application/pdf", sizeBytes: 120_000 },
        { filename: "../../evil.exe", contentType: "application/octet-stream", sizeBytes: 500 },
        { filename: "huge.pdf", contentType: "application/pdf", sizeBytes: 25_000_000 },
      ],
    });

    const normalized = normalizeInboundEmail(payload);
    expect(normalized.idempotencyKey).toBe("email:evt_001");
    expect(normalized.threadIds).toEqual(["<msg-1@acme.com>", "<msg-0@acme.com>"]);
    expect(normalized.attachments[0].accepted).toBe(true);
    expect(normalized.attachments[1].accepted).toBe(false);
    expect(normalized.attachments[1].filename).toBe("evil.exe");
    expect(normalized.attachments[2].accepted).toBe(false);

    const raw = JSON.stringify(payload);
    const sig = crypto.createHmac("sha256", "email-sec").update(raw).digest("hex");
    expect(verifyEmailWebhookSignature({ rawBody: raw, secret: "email-sec", signatureHeader: sig })).toBe(true);
    expect(verifyEmailWebhookSignature({ rawBody: raw, secret: "email-sec", signatureHeader: "bad" })).toBe(false);
  });

  it("blocks executable extensions even if disguised with allowed MIME type", () => {
    const res = sanitizeAttachments([
      { filename: "invoice.pdf.exe", contentType: "application/pdf", sizeBytes: 100 },
    ]);
    expect(res[0].accepted).toBe(false);
  });
});

describe("WhatsApp Business Platform (Official Meta Cloud API)", () => {
  it("verifies GET hub.challenge handshake and POST X-Hub-Signature-256", () => {
    expect(
      verifyWhatsAppChallenge({
        mode: "subscribe",
        verifyToken: "my-verify-token",
        challenge: "123456789",
        expectedVerifyToken: "my-verify-token",
      })
    ).toEqual({ ok: true, challenge: "123456789" });

    expect(
      verifyWhatsAppChallenge({
        mode: "subscribe",
        verifyToken: "wrong",
        challenge: "123456789",
        expectedVerifyToken: "my-verify-token",
      }).ok
    ).toBe(false);

    const samplePayload = {
      object: "whatsapp_business_account" as const,
      entry: [
        {
          id: "waba_123",
          changes: [
            {
              field: "messages",
              value: {
                contacts: [{ wa_id: "919876543210", profile: { name: "Rohan" } }],
                messages: [
                  {
                    id: "wamid.HBgMOTE5",
                    from: "919876543210",
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: "text" as const,
                    text: { body: "Bhai website Diwali se pehle ready chahiye" },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const raw = JSON.stringify(samplePayload);
    const sig = `sha256=${crypto.createHmac("sha256", "meta-app-secret").update(raw).digest("hex")}`;
    expect(verifyWhatsAppSignature({ rawBody: raw, appSecret: "meta-app-secret", signatureHeader: sig })).toBe(true);

    const parsed = WhatsAppWebhookPayloadSchema.parse(samplePayload);
    const msgs = extractWhatsAppMessages(parsed);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].senderPhoneE164).toBe("+919876543210");
    expect(msgs[0].idempotencyKey).toBe("whatsapp:wamid.HBgMOTE5");
    expect(msgs[0].bodyText).toContain("Diwali");
    expect(normalizePhoneE164("91 98765-43210")).toBe("+919876543210");
    expect(isWithinWhatsAppReplyWindow(msgs[0].receivedAt)).toBe(true);
    expect(
      isWithinWhatsAppReplyWindow(new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString())
    ).toBe(false);
  });
});

describe("Notifications — all 5 required event types", () => {
  it("deduplicates recipients and builds rows for request_new, reply_received, assigned, conflict_detected, brief_ready", () => {
    const events = [
      "request_new",
      "reply_received",
      "assigned",
      "conflict_detected",
      "brief_ready",
    ] as const;

    for (const evt of events) {
      const rows = buildNotificationRows({
        organizationId: "org-1",
        recipientUserIds: ["u1", "u2", "u1"],
        type: evt,
        title: `Event ${evt}`,
      });
      expect(rows).toHaveLength(2);
      expect(rows[0].type).toBe(evt);
    }
  });
});
