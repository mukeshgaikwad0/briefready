import { NextRequest } from "next/server";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptCredentials } from "@/modules/integrations/crypto";
import {
  InboundEmailPayloadSchema,
  normalizeInboundEmail,
  verifyEmailWebhookSignature,
} from "@/modules/integrations/email";
import { ingestExternalInboundMessage } from "@/modules/integrations/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WEBHOOK_BYTES = 256 * 1024;

function parseBytea(val: unknown): Buffer {
  if (Buffer.isBuffer(val)) return val;
  if (typeof val === "string" && val.startsWith("\\x")) {
    return Buffer.from(val.slice(2), "hex");
  }
  return Buffer.from(String(val), "base64");
}

/**
 * POST /api/webhooks/email/[integrationId]
 * Secure, signature-verified, idempotent inbound email webhook endpoint.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ integrationId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  const { integrationId } = await context.params;

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return apiError({
      code: "PAYLOAD_TOO_LARGE",
      message: "Webhook payload exceeds 256 KB limit.",
      status: 413,
      meta: buildMeta(requestId, startedAt),
    });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return apiError({
      code: "INTERNAL_ERROR",
      message: "Database not configured for webhook processing.",
      status: 503,
      meta: buildMeta(requestId, startedAt),
    });
  }

  const admin = createSupabaseAdminClient() as any;
  const { data: integration } = await admin
    .from("integrations")
    .select("id, organization_id, provider, status, encrypted_credentials")
    .eq("id", integrationId)
    .in("provider", ["email_resend", "email_postmark"])
    .maybeSingle();

  if (!integration || integration.status !== "active") {
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Active email integration not found.",
      status: 404,
      meta: buildMeta(requestId, startedAt),
    });
  }

  const sigHeader =
    request.headers.get("x-briefready-signature") ||
    request.headers.get("x-webhook-signature") ||
    request.headers.get("svix-signature");

  let secret = process.env.RESEND_WEBHOOK_SECRET || "";
  if (integration.encrypted_credentials) {
    try {
      const creds = decryptCredentials(parseBytea(integration.encrypted_credentials));
      if (typeof creds.webhookSecret === "string") secret = creds.webhookSecret;
    } catch {
      return apiError({
        code: "INTERNAL_ERROR",
        message: "Unable to decrypt integration credentials.",
        status: 500,
        meta: buildMeta(requestId, startedAt),
      });
    }
  }

  if (!verifyEmailWebhookSignature({ rawBody, secret, signatureHeader: sigHeader })) {
    return apiError({
      code: "CONSENT_REQUIRED",
      message: "Invalid webhook signature.",
      status: 401,
      meta: buildMeta(requestId, startedAt),
    });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return apiError({
      code: "INVALID_JSON",
      message: "Malformed webhook JSON.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  const validated = InboundEmailPayloadSchema.safeParse(parsedJson);
  if (!validated.success) {
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Invalid inbound email payload.",
      status: 400,
      details: validated.error.issues.map((i) => ({
        field: i.path.join(".") || "body",
        message: i.message,
      })),
      meta: buildMeta(requestId, startedAt),
    });
  }

  const normalized = normalizeInboundEmail(validated.data);
  const result = await ingestExternalInboundMessage(admin, {
    organizationId: integration.organization_id,
    integrationId: integration.id,
    provider: integration.provider,
    channel: "email",
    idempotencyKey: normalized.idempotencyKey,
    externalMessageId: normalized.externalMessageId,
    clientEmail: normalized.senderEmail,
    clientName: normalized.senderName,
    subjectOrTitle: normalized.subject,
    bodyText: normalized.bodyText,
    threadExternalIds: normalized.threadIds,
    attachmentsMeta: normalized.attachments,
    receivedAt: normalized.receivedAt,
    rawPayload: { eventId: validated.data.eventId, subject: normalized.subject },
  });

  return apiSuccess(result, buildMeta(requestId, startedAt), 200);
}
