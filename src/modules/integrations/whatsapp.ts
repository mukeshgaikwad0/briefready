import { z } from "zod";
import { safeTokenEqual, verifyHmacSha256 } from "./crypto";

/**
 * Official WhatsApp Business Platform (Meta Cloud API) webhook handler helpers.
 * Uses ONLY documented Meta Cloud API webhook formats — zero unofficial automation.
 */

export const CUSTOMER_SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24h Meta reply window

export const WhatsAppMessageSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(5),
  timestamp: z.string().optional(),
  type: z.enum(["text", "image", "document", "audio", "video", "interactive", "unknown"]).catch("unknown"),
  text: z.object({ body: z.string() }).optional(),
  image: z.object({ id: z.string().optional(), caption: z.string().optional(), mime_type: z.string().optional() }).optional(),
  document: z.object({ id: z.string().optional(), filename: z.string().optional(), caption: z.string().optional(), mime_type: z.string().optional() }).optional(),
  context: z.object({ id: z.string().optional(), from: z.string().optional() }).optional(),
});

export const WhatsAppWebhookPayloadSchema = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z
    .array(
      z.object({
        id: z.string(),
        changes: z.array(
          z.object({
            field: z.string(),
            value: z.object({
              messaging_product: z.string().optional(),
              metadata: z
                .object({
                  display_phone_number: z.string().optional(),
                  phone_number_id: z.string().optional(),
                })
                .optional(),
              contacts: z
                .array(
                  z.object({
                    profile: z.object({ name: z.string().optional() }).optional(),
                    wa_id: z.string(),
                  })
                )
                .optional(),
              messages: z.array(WhatsAppMessageSchema).optional(),
            }),
          })
        ),
      })
    )
    .default([]),
});

export interface NormalizedWhatsAppMessage {
  idempotencyKey: string;
  externalMessageId: string;
  senderPhoneE164: string;
  senderName: string;
  bodyText: string;
  replyToMessageId?: string;
  receivedAt: string;
  mediaMeta: Array<{ type: string; mimeType?: string; filename?: string; mediaId?: string }>;
}

/**
 * Normalizes a WhatsApp `wa_id` or phone string to strict E.164 (`+<digits>`).
 */
export function normalizePhoneE164(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits ? `+${digits}` : raw;
}

/**
 * Verifies Meta's GET webhook subscription handshake (`hub.mode`, `hub.verify_token`).
 */
export function verifyWhatsAppChallenge(params: {
  mode: string | null;
  verifyToken: string | null;
  challenge: string | null;
  expectedVerifyToken: string;
}): { ok: boolean; challenge?: string } {
  if (
    params.mode === "subscribe" &&
    params.verifyToken &&
    params.challenge &&
    safeTokenEqual(params.verifyToken, params.expectedVerifyToken)
  ) {
    return { ok: true, challenge: params.challenge };
  }
  return { ok: false };
}

/**
 * Verifies Meta Cloud API `X-Hub-Signature-256` header over the raw request bytes.
 */
export function verifyWhatsAppSignature(params: {
  rawBody: string;
  appSecret: string;
  signatureHeader: string | null;
}): boolean {
  if (!params.signatureHeader) return false;
  return verifyHmacSha256({
    rawBody: params.rawBody,
    secret: params.appSecret,
    signatureHeader: params.signatureHeader,
    prefix: "sha256=",
  });
}

/**
 * Extracts normalized inbound messages from an official WhatsApp Cloud API payload.
 */
export function extractWhatsAppMessages(
  payload: z.infer<typeof WhatsAppWebhookPayloadSchema>
): NormalizedWhatsAppMessage[] {
  const out: NormalizedWhatsAppMessage[] = [];

  for (const entry of payload.entry) {
    for (const change of entry.changes) {
      if (change.field !== "messages") continue;
      const value = change.value;
      const contactsMap = new Map<string, string>();
      for (const c of value.contacts ?? []) {
        contactsMap.set(c.wa_id, c.profile?.name || "WhatsApp Client");
      }

      for (const msg of value.messages ?? []) {
        const senderPhoneE164 = normalizePhoneE164(msg.from);
        const senderName = contactsMap.get(msg.from) || "WhatsApp Client";
        const mediaMeta: NormalizedWhatsAppMessage["mediaMeta"] = [];

        let bodyText = "";
        if (msg.type === "text" && msg.text?.body) {
          bodyText = msg.text.body;
        } else if (msg.type === "image") {
          bodyText = msg.image?.caption || "[Image attachment received via WhatsApp]";
          mediaMeta.push({
            type: "image",
            mimeType: msg.image?.mime_type,
            mediaId: msg.image?.id,
          });
        } else if (msg.type === "document") {
          bodyText =
            msg.document?.caption ||
            `[Document received: ${msg.document?.filename ?? "file"}]`;
          mediaMeta.push({
            type: "document",
            mimeType: msg.document?.mime_type,
            filename: msg.document?.filename,
            mediaId: msg.document?.id,
          });
        } else {
          bodyText = `[${msg.type} message received via WhatsApp]`;
        }

        const tsMs = msg.timestamp
          ? Number.parseInt(msg.timestamp, 10) * 1000
          : Date.now();

        out.push({
          idempotencyKey: `whatsapp:${msg.id}`,
          externalMessageId: msg.id,
          senderPhoneE164,
          senderName,
          bodyText: bodyText.trim().slice(0, 15_000),
          replyToMessageId: msg.context?.id,
          receivedAt: Number.isFinite(tsMs)
            ? new Date(tsMs).toISOString()
            : new Date().toISOString(),
          mediaMeta,
        });
      }
    }
  }

  return out;
}

/**
 * Checks whether an inbound WhatsApp message still sits within Meta's official
 * 24-hour customer service window. BriefReady NEVER sends automated messages either way.
 */
export function isWithinWhatsAppReplyWindow(
  lastInboundReceivedAt: string,
  nowMs: number = Date.now()
): boolean {
  const lastMs = new Date(lastInboundReceivedAt).getTime();
  if (!Number.isFinite(lastMs)) return false;
  return nowMs - lastMs >= 0 && nowMs - lastMs <= CUSTOMER_SERVICE_WINDOW_MS;
}
