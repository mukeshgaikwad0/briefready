import { NextRequest, NextResponse } from "next/server";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptCredentials } from "@/modules/integrations/crypto";
import { ingestExternalInboundMessage } from "@/modules/integrations/ingest";
import {
  extractWhatsAppMessages,
  verifyWhatsAppChallenge,
  verifyWhatsAppSignature,
  WhatsAppWebhookPayloadSchema,
} from "@/modules/integrations/whatsapp";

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
 * GET /api/webhooks/whatsapp/[integrationId]
 * Official Meta WhatsApp Business Platform subscription verification endpoint.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ integrationId: string }> }
) {
  const { integrationId } = await context.params;
  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token");
  const challenge = request.nextUrl.searchParams.get("hub.challenge");

  let expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || "";

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = createSupabaseAdminClient() as any;
      const { data: integration } = await admin
        .from("integrations")
        .select("encrypted_credentials")
        .eq("id", integrationId)
        .eq("provider", "whatsapp_meta")
        .maybeSingle();

      if (integration?.encrypted_credentials) {
        const creds = decryptCredentials(parseBytea(integration.encrypted_credentials));
        if (typeof creds.verifyToken === "string") expectedToken = creds.verifyToken;
      }
    } catch {
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  const verified = verifyWhatsAppChallenge({
    mode,
    verifyToken: token,
    challenge,
    expectedVerifyToken: expectedToken,
  });

  if (!verified.ok) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return new NextResponse(verified.challenge, { status: 200 });
}

/**
 * POST /api/webhooks/whatsapp/[integrationId]
 * Receives verified, idempotent inbound messages from the official Meta Cloud API.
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
      message: "Database not configured for WhatsApp webhooks.",
      status: 503,
      meta: buildMeta(requestId, startedAt),
    });
  }

  const admin = createSupabaseAdminClient() as any;
  const { data: integration } = await admin
    .from("integrations")
    .select("id, organization_id, status, encrypted_credentials")
    .eq("id", integrationId)
    .eq("provider", "whatsapp_meta")
    .maybeSingle();

  if (!integration || integration.status !== "active") {
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Active WhatsApp Business integration not found.",
      status: 404,
      meta: buildMeta(requestId, startedAt),
    });
  }

  let appSecret = process.env.WHATSAPP_APP_SECRET || "";
  if (integration.encrypted_credentials) {
    try {
      const creds = decryptCredentials(parseBytea(integration.encrypted_credentials));
      if (typeof creds.webhookSecret === "string") appSecret = creds.webhookSecret;
    } catch {
      return apiError({
        code: "INTERNAL_ERROR",
        message: "Unable to decrypt integration credentials.",
        status: 500,
        meta: buildMeta(requestId, startedAt),
      });
    }
  }

  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyWhatsAppSignature({ rawBody, appSecret, signatureHeader: signature })) {
    return apiError({
      code: "CONSENT_REQUIRED",
      message: "Invalid X-Hub-Signature-256 signature.",
      status: 401,
      meta: buildMeta(requestId, startedAt),
    });
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return apiError({
      code: "INVALID_JSON",
      message: "Malformed webhook JSON.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  const validated = WhatsAppWebhookPayloadSchema.safeParse(jsonBody);
  if (!validated.success) {
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Invalid Meta WhatsApp Cloud API payload.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  const messages = extractWhatsAppMessages(validated.data);
  const results = [];

  for (const msg of messages) {
    const res = await ingestExternalInboundMessage(admin, {
      organizationId: integration.organization_id,
      integrationId: integration.id,
      provider: "whatsapp_meta",
      channel: "whatsapp",
      idempotencyKey: msg.idempotencyKey,
      externalMessageId: msg.externalMessageId,
      clientPhoneE164: msg.senderPhoneE164,
      clientName: msg.senderName,
      subjectOrTitle: `WhatsApp inquiry from ${msg.senderName}`,
      bodyText: msg.bodyText,
      threadExternalIds: msg.replyToMessageId ? [msg.replyToMessageId] : [],
      attachmentsMeta: msg.mediaMeta,
      receivedAt: msg.receivedAt,
      rawPayload: { messageId: msg.externalMessageId, from: msg.senderPhoneE164 },
    });
    results.push(res);
  }

  return apiSuccess(
    {
      received: messages.length,
      processed: results.filter((r) => r.status === "processed").length,
      duplicates: results.filter((r) => r.status === "duplicate").length,
    },
    buildMeta(requestId, startedAt),
    200
  );
}
