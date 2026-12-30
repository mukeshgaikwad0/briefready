import { NextRequest, NextResponse } from "next/server";
import { runAnalyzeService } from "@/lib/analyze-service";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkPortalRateLimit } from "@/modules/portal/rate-limit";
import {
  computeSubmissionFingerprint,
  detectPortalSpam,
  formatConfirmationCode,
  formatPortalSubmissionMessage,
  OrgSlugSchema,
  PORTAL_LIMITS,
  PublicPortalSubmissionSchema,
  sha256Hex,
} from "@/modules/portal/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function isSupabaseAdminReady(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

/**
 * GET /api/public/request/[orgSlug]
 * Returns ONLY public, non-sensitive portal metadata for the given organization slug.
 * Never exposes organization IDs, members, clients, emails, integrations, or settings.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  const { orgSlug } = await context.params;

  const parsedSlug = OrgSlugSchema.safeParse(orgSlug);
  if (!parsedSlug.success) {
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Invalid organization portal URL.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  if (!isSupabaseAdminReady()) {
    return apiError({
      code: "INTERNAL_ERROR",
      message: "Public portal is not yet connected to a database.",
      status: 503,
      meta: buildMeta(requestId, startedAt),
    });
  }

  try {
    const admin = createSupabaseAdminClient() as any;
    const { data: org, error } = await admin
      .from("organizations")
      .select("name, slug")
      .eq("slug", parsedSlug.data)
      .maybeSingle();

    if (error) throw error;
    if (!org) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "No public request portal exists for this organization.",
        status: 404,
        meta: buildMeta(requestId, startedAt),
      });
    }

    return apiSuccess(
      {
        organizationName: org.name as string,
        slug: org.slug as string,
        portalTitle: `Submit a Project Request to ${org.name}`,
        portalSubtitle:
          "Share your scope, deliverables, and preferred timeline. Your original submission is preserved verbatim for accurate review.",
      },
      buildMeta(requestId, startedAt)
    );
  } catch {
    return apiError({
      code: "INTERNAL_ERROR",
      message: "Unable to load this request portal right now.",
      status: 500,
      meta: buildMeta(requestId, startedAt),
    });
  }
}

/**
 * POST /api/public/request/[orgSlug]
 * Public client request intake with:
 * - Strict Zod validation & 32 KB payload cap
 * - Honeypot + minimum dwell-time anti-spam checks
 * - Sliding-window rate limiting per IP + org slug
 * - Deterministic duplicate submission prevention (409)
 * - Immutable inbound message storage (SHA-256)
 * - Optional connection to the existing Gemini / rules-only AI analysis pipeline
 * - Agency workspace notifications & audit trail
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  const { orgSlug } = await context.params;

  const parsedSlug = OrgSlugSchema.safeParse(orgSlug);
  if (!parsedSlug.success) {
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Invalid organization portal URL.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  // Content-Type check
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return apiError({
      code: "INVALID_CONTENT_TYPE",
      message: "Content-Type header must be application/json.",
      status: 415,
      meta: buildMeta(requestId, startedAt),
    });
  }

  // Rate limit per IP + org slug
  const ip = extractClientIp(request);
  const rl = checkPortalRateLimit(`portal:${parsedSlug.data}:${ip}`);
  if (!rl.allowed) {
    const res = apiError({
      code: "GEMINI_RATE_LIMITED",
      message: `Too many submissions. Please wait ${rl.retryAfterSeconds} seconds and try again.`,
      status: 429,
      meta: buildMeta(requestId, startedAt),
    });
    res.headers.set("Retry-After", String(rl.retryAfterSeconds));
    return res;
  }

  // Read body + hard byte cap
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return apiError({
      code: "INVALID_JSON",
      message: "Unable to read submission body.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  if (Buffer.byteLength(rawBody, "utf8") > PORTAL_LIMITS.MAX_BODY_BYTES) {
    return apiError({
      code: "PAYLOAD_TOO_LARGE",
      message: `Submission exceeds maximum size of ${PORTAL_LIMITS.MAX_BODY_BYTES} bytes.`,
      status: 413,
      meta: buildMeta(requestId, startedAt),
    });
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return apiError({
      code: "INVALID_JSON",
      message: "Submission body must be valid JSON.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  // Zod validation
  const parsed = PublicPortalSubmissionSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Please review the highlighted form fields.",
      status: 400,
      details: parsed.error.issues.map((i) => ({
        field: i.path.join(".") || "body",
        message: i.message,
      })),
      meta: buildMeta(requestId, startedAt),
    });
  }

  // Anti-spam check (honeypot + dwell time)
  const spam = detectPortalSpam(parsed.data);
  if (spam.isSpam) {
    if (spam.reason === "honeypot") {
      // Silently accept bot trap without creating any DB records
      return apiSuccess(
        {
          confirmationCode: formatConfirmationCode(requestId),
          projectTitle: parsed.data.projectTitle,
          submittedAt: new Date().toISOString(),
          aiAnalysisTriggered: false,
        },
        buildMeta(requestId, startedAt),
        200
      );
    }
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Submission was sent too quickly. Please review your details and try again.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  if (!isSupabaseAdminReady()) {
    return apiError({
      code: "INTERNAL_ERROR",
      message: "Public portal storage is not configured on this server.",
      status: 503,
      meta: buildMeta(requestId, startedAt),
    });
  }

  try {
    const admin = createSupabaseAdminClient() as any;

    // 1. Resolve target organization strictly by slug
    const { data: org, error: orgErr } = await admin
      .from("organizations")
      .select("id, name, slug")
      .eq("slug", parsedSlug.data)
      .maybeSingle();
    if (orgErr) throw orgErr;
    if (!org) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "Organization portal not found.",
        status: 404,
        meta: buildMeta(requestId, startedAt),
      });
    }

    // 2. Duplicate submission check via deterministic SHA-256 fingerprint
    const fingerprint = computeSubmissionFingerprint(org.id, parsed.data);
    const externalMessageId = `portal:${fingerprint}`;
    const { data: existingMsg } = await admin
      .from("messages")
      .select("id, request_id, created_at")
      .eq("organization_id", org.id)
      .eq("channel", "portal")
      .eq("external_message_id", externalMessageId)
      .maybeSingle();

    if (existingMsg) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: `This request was already submitted (Reference: ${formatConfirmationCode(
              existingMsg.request_id
            )}). No duplicate copy was created.`,
          },
          meta: buildMeta(requestId, startedAt),
        },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }

    // 3. Find or create client record scoped strictly to this organization
    let clientId: string;
    const { data: existingClient } = await admin
      .from("clients")
      .select("id")
      .eq("organization_id", org.id)
      .ilike("email", parsed.data.email)
      .maybeSingle();

    if (existingClient?.id) {
      clientId = existingClient.id;
    } else {
      const { data: newClient, error: cErr } = await admin
        .from("clients")
        .insert({
          organization_id: org.id,
          name: parsed.data.name,
          company: parsed.data.company?.trim() || null,
          email: parsed.data.email,
          preferred_channel: "portal",
        })
        .select("id")
        .single();
      if (cErr) throw cErr;
      clientId = newClient.id;
    }

    // 4. Resolve or create 'portal' request source
    let sourceId: string | null = null;
    const { data: existingSource } = await admin
      .from("request_sources")
      .select("id")
      .eq("organization_id", org.id)
      .eq("type", "portal")
      .maybeSingle();

    if (existingSource?.id) {
      sourceId = existingSource.id;
    } else {
      const { data: createdSource } = await admin
        .from("request_sources")
        .insert({
          organization_id: org.id,
          type: "portal",
          label: "Public Request Portal",
          is_active: true,
        })
        .select("id")
        .maybeSingle();
      sourceId = createdSource?.id ?? null;
    }

    // 5. Create new request
    const formattedMessage = formatPortalSubmissionMessage(parsed.data);
    const { data: requestRow, error: rErr } = await admin
      .from("requests")
      .insert({
        organization_id: org.id,
        client_id: clientId,
        source_id: sourceId,
        title: parsed.data.projectTitle,
        status: "new",
        priority: "normal",
        detected_language: "en",
      })
      .select("id, created_at")
      .single();
    if (rErr) throw rErr;

    // 6. Store original submission as an immutable inbound message
    const { data: messageRow, error: mErr } = await admin
      .from("messages")
      .insert({
        organization_id: org.id,
        request_id: requestRow.id,
        direction: "inbound",
        channel: "portal",
        external_message_id: externalMessageId,
        body_immutable: formattedMessage,
        body_hash_sha256: sha256Hex(formattedMessage),
        language_hint: "en",
      })
      .select("id")
      .single();
    if (mErr) throw mErr;

    // 7. Optional AI analysis via existing BriefReady pipeline
    let aiAnalysisTriggered = false;
    let engineUsed: "gemini" | "rules_only" | undefined;

    if (parsed.data.runAiAnalysis) {
      try {
        const result = await runAnalyzeService({
          projectName: parsed.data.projectTitle,
          clientText: formattedMessage,
          consentGiven: true,
          engineMode: "smart",
          allowFallback: true,
        });
        aiAnalysisTriggered = true;
        engineUsed = result.engineUsed;

        const { data: analysisRow, error: aErr } = await admin
          .from("analyses")
          .insert({
            organization_id: org.id,
            request_id: requestRow.id,
            trigger_message_id: messageRow.id,
            version_number: 1,
            engine_used: result.engineUsed,
            model_name: result.model ?? null,
            fallback_used: result.fallbackUsed,
            requires_manual_review: true,
            validation_report: result.extraction?.validationReport ?? {},
            structured_domains: result.extraction?.domains ?? {},
          })
          .select("id")
          .single();

        if (!aErr && analysisRow) {
          for (const f of result.analysis.findings) {
            const { data: findingRow } = await admin
              .from("findings")
              .insert({
                organization_id: org.id,
                analysis_id: analysisRow.id,
                category: f.category,
                title: f.title,
                detail: f.detail,
                status: f.status,
                original_ai_status: f.status,
                added_by_user: false,
                note: f.note ?? null,
              })
              .select("id")
              .maybeSingle();

            if (findingRow && f.evidence.length > 0) {
              await admin.from("evidence").insert(
                f.evidence.map((ev) => ({
                  organization_id: org.id,
                  finding_id: findingRow.id,
                  message_id: messageRow.id,
                  quote_text: ev.text,
                  start_offset: ev.start,
                  end_offset: ev.end,
                  match_type: "exact",
                  is_non_english: Boolean(ev.isNonEnglish),
                  english_gloss: ev.englishGloss ?? null,
                }))
              );
            }
          }

          await admin
            .from("requests")
            .update({
              latest_analysis_id: analysisRow.id,
              detected_language: result.analysis.detectedLanguage,
              status: "needs_review",
            })
            .eq("id", requestRow.id)
            .eq("organization_id", org.id);
        }
      } catch {
        // Non-fatal: original request & immutable message are already safely stored
      }
    }

    // 8. Notify agency owners/admins/managers + record activity log
    const { data: recipients } = await admin
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", org.id)
      .in("role", ["owner", "admin", "manager"]);

    if (recipients && recipients.length > 0) {
      await admin.from("notifications").insert(
        recipients.map((r: { user_id: string }) => ({
          organization_id: org.id,
          recipient_user_id: r.user_id,
          type: "request_new",
          title: `New portal request: ${parsed.data.projectTitle}`,
          body: `Submitted by ${parsed.data.name}${
            parsed.data.company ? ` (${parsed.data.company})` : ""
          } via Public Portal.`,
          link_path: `/app/requests/${requestRow.id}`,
        }))
      );
    }

    await admin.from("activity_logs").insert({
      organization_id: org.id,
      actor_user_id: null,
      entity_type: "request",
      entity_id: requestRow.id,
      action: "request.portal_submitted",
      diff_payload: {
        channel: "portal",
        aiAnalysisTriggered,
        engineUsed: engineUsed ?? null,
      },
    });

    // Return strictly non-sensitive confirmation payload (never expose internal org IDs!)
    return apiSuccess(
      {
        confirmationCode: formatConfirmationCode(requestRow.id),
        organizationName: org.name as string,
        projectTitle: parsed.data.projectTitle,
        submittedAt: requestRow.created_at as string,
        aiAnalysisTriggered,
      },
      buildMeta(requestId, startedAt, {
        engineUsed,
      }),
      201
    );
  } catch {
    return apiError({
      code: "INTERNAL_ERROR",
      message: "Unable to save your request right now. Please try again shortly.",
      status: 500,
      meta: buildMeta(requestId, startedAt),
    });
  }
}
