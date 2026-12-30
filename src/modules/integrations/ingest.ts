import "server-only";
import crypto from "crypto";
import { emitNotifications, getOrgLeadRecipientIds } from "@/modules/notifications/service";

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

export interface NormalizedInboundEvent {
  organizationId: string;
  integrationId: string;
  provider: "email_resend" | "email_postmark" | "whatsapp_meta";
  channel: "email" | "whatsapp";
  idempotencyKey: string;
  externalMessageId: string;
  clientEmail?: string;
  clientPhoneE164?: string;
  clientName: string;
  subjectOrTitle: string;
  bodyText: string;
  threadExternalIds?: string[];
  attachmentsMeta?: unknown[];
  receivedAt: string;
  rawPayload: Record<string, unknown>;
}

/**
 * Shared idempotent webhook ingestion pipeline:
 * 1. Inserts `webhook_events` row guarded by UNIQUE(provider, idempotency_key).
 *    If already received → returns `{ status: "duplicate" }` immediately (no side effects).
 * 2. Matches existing client by email (email) or E.164 phone (WhatsApp), scoped to org.
 * 3. Correlates existing request thread (by `In-Reply-To`/`References` or WhatsApp context);
 *    creates a new request if no thread matches.
 * 4. Appends the original inbound message immutably with SHA-256 hash.
 * 5. Emits `request_new` or `reply_received` notification to agency leads & logs activity.
 *
 * NEVER sends any automated reply to the client.
 */
export async function ingestExternalInboundMessage(
  admin: any,
  event: NormalizedInboundEvent
): Promise<{ status: "processed" | "duplicate"; requestId?: string; messageId?: string }> {
  // 1. Idempotency claim
  const { error: hookErr } = await admin.from("webhook_events").insert({
    organization_id: event.organizationId,
    integration_id: event.integrationId,
    provider: event.provider,
    idempotency_key: event.idempotencyKey,
    signature_status: "verified",
    processing_status: "pending",
    payload_json: event.rawPayload,
  });

  if (hookErr) {
    if (hookErr.code === "23505") {
      return { status: "duplicate" };
    }
    throw hookErr;
  }

  try {
    // 2. Match or create client strictly scoped to organizationId
    let clientId: string | null = null;
    if (event.clientEmail) {
      const { data: existing } = await admin
        .from("clients")
        .select("id")
        .eq("organization_id", event.organizationId)
        .ilike("email", event.clientEmail)
        .maybeSingle();
      if (existing?.id) clientId = existing.id;
    } else if (event.clientPhoneE164) {
      const { data: existing } = await admin
        .from("clients")
        .select("id")
        .eq("organization_id", event.organizationId)
        .eq("phone_e164", event.clientPhoneE164)
        .maybeSingle();
      if (existing?.id) clientId = existing.id;
    }

    if (!clientId) {
      const { data: created, error: cErr } = await admin
        .from("clients")
        .insert({
          organization_id: event.organizationId,
          name: event.clientName,
          email: event.clientEmail ?? null,
          phone_e164: event.clientPhoneE164 ?? null,
          preferred_channel: event.channel,
        })
        .select("id")
        .single();
      if (cErr) throw cErr;
      clientId = created.id;
    }

    // 3. Thread correlation: look up parent message by external_message_id
    let requestId: string | null = null;
    let isReply = false;

    if (event.threadExternalIds && event.threadExternalIds.length > 0) {
      const { data: parentMsg } = await admin
        .from("messages")
        .select("request_id")
        .eq("organization_id", event.organizationId)
        .in("external_message_id", event.threadExternalIds)
        .limit(1)
        .maybeSingle();

      if (parentMsg?.request_id) {
        requestId = parentMsg.request_id;
        isReply = true;
      }
    }

    // For WhatsApp without explicit reply-to context, attach to most recent open request from same client
    if (!requestId && event.channel === "whatsapp" && clientId) {
      const { data: openReq } = await admin
        .from("requests")
        .select("id")
        .eq("organization_id", event.organizationId)
        .eq("client_id", clientId)
        .in("status", ["new", "analyzing", "needs_review", "awaiting_client", "conflict"])
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (openReq?.id) {
        requestId = openReq.id;
        isReply = true;
      }
    }

    // Create new request if unmatched
    if (!requestId) {
      const { data: reqRow, error: rErr } = await admin
        .from("requests")
        .insert({
          organization_id: event.organizationId,
          client_id: clientId,
          title: event.subjectOrTitle.slice(0, 160),
          status: "new",
          priority: "normal",
          detected_language: "en",
        })
        .select("id")
        .single();
      if (rErr) throw rErr;
      requestId = reqRow.id;
    } else {
      await admin
        .from("requests")
        .update({ status: "needs_review" })
        .eq("id", requestId)
        .eq("organization_id", event.organizationId);
    }

    // 4. Insert immutable inbound message
    const { data: msgRow, error: mErr } = await admin
      .from("messages")
      .insert({
        organization_id: event.organizationId,
        request_id: requestId,
        direction: "inbound",
        channel: event.channel,
        external_message_id: event.externalMessageId,
        body_immutable: event.bodyText,
        body_hash_sha256: sha256(event.bodyText),
        attachments_meta: event.attachmentsMeta ?? [],
        received_at: event.receivedAt,
      })
      .select("id")
      .single();
    if (mErr) {
      if (mErr.code === "23505") {
        await admin
          .from("webhook_events")
          .update({ processing_status: "duplicate", processed_at: new Date().toISOString() })
          .eq("provider", event.provider)
          .eq("idempotency_key", event.idempotencyKey);
        return { status: "duplicate" };
      }
      throw mErr;
    }

    // 5. Mark webhook processed + notify team leads + log activity
    await admin
      .from("webhook_events")
      .update({ processing_status: "processed", processed_at: new Date().toISOString() })
      .eq("provider", event.provider)
      .eq("idempotency_key", event.idempotencyKey);

    const leads = await getOrgLeadRecipientIds(admin, event.organizationId);
    await emitNotifications(admin, {
      organizationId: event.organizationId,
      recipientUserIds: leads,
      type: isReply ? "reply_received" : "request_new",
      title: isReply
        ? `New ${event.channel} client reply`
        : `New ${event.channel} request: ${event.subjectOrTitle}`,
      body: `From ${event.clientName}. Review in BriefReady before responding.`,
      linkPath: `/app/requests/${requestId}`,
    });

    await admin.from("activity_logs").insert({
      organization_id: event.organizationId,
      actor_user_id: null,
      entity_type: "request",
      entity_id: requestId,
      action: isReply ? `reply.${event.channel}_received` : `request.${event.channel}_created`,
      diff_payload: {
        provider: event.provider,
        externalMessageId: event.externalMessageId,
      },
    });

    return {
      status: "processed",
      requestId: requestId ?? undefined,
      messageId: msgRow.id,
    };
  } catch (err) {
    await admin
      .from("webhook_events")
      .update({
        processing_status: "failed",
        error_message: err instanceof Error ? err.message : "Processing failed",
        processed_at: new Date().toISOString(),
      })
      .eq("provider", event.provider)
      .eq("idempotency_key", event.idempotencyKey);
    throw err;
  }
}
