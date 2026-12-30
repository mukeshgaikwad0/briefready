import { NextRequest } from "next/server";
import { runAnalyzeService } from "@/lib/analyze-service";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import { emitNotifications, getOrgLeadRecipientIds } from "@/modules/notifications/service";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/orgs/[orgId]/requests/[reqId]/analyze
 * Connects the persisted Request Detail view directly to the existing Gemini
 * extraction engine (runAnalyzeService) and saves versioned analyses, findings,
 * and exact verified evidence spans to PostgreSQL.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; reqId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, reqId } = await context.params;
    const ctx = await requireOrgRole(orgId, "member");
    const supabase = (await createSupabaseServerClient()) as any;
    const body = await request.json().catch(() => ({}));

    const { data: reqRow, error: rErr } = await supabase
      .from("requests")
      .select("id, title, organization_id")
      .eq("id", reqId)
      .eq("organization_id", ctx.organizationId)
      .single();
    if (rErr) throw rErr;

    const { data: firstInbound, error: mErr } = await supabase
      .from("messages")
      .select("id, body_immutable")
      .eq("request_id", reqRow.id)
      .eq("organization_id", ctx.organizationId)
      .eq("direction", "inbound")
      .order("received_at", { ascending: true })
      .limit(1)
      .single();
    if (mErr || !firstInbound) {
      throw new Error("No inbound client message found to analyze.");
    }

    // Reuse existing verified Gemini + fallback engine
    const result = await runAnalyzeService({
      projectName: reqRow.title,
      clientText: firstInbound.body_immutable,
      consentGiven: true,
      engineMode: body.engineMode === "rules_only" ? "rules_only" : "smart",
      allowFallback: true,
    });

    // Compute next version number
    const { data: prevVersions } = await supabase
      .from("analyses")
      .select("version_number")
      .eq("request_id", reqRow.id)
      .eq("organization_id", ctx.organizationId)
      .order("version_number", { ascending: false })
      .limit(1);
    const nextVersion = (prevVersions?.[0]?.version_number ?? 0) + 1;

    const { data: analysisRow, error: aErr } = await supabase
      .from("analyses")
      .insert({
        organization_id: ctx.organizationId,
        request_id: reqRow.id,
        trigger_message_id: firstInbound.id,
        version_number: nextVersion,
        engine_used: result.engineUsed,
        model_name: result.model ?? null,
        fallback_used: result.fallbackUsed,
        requires_manual_review: true,
        validation_report: result.extraction?.validationReport ?? {},
        structured_domains: result.extraction?.domains ?? {},
        created_by: ctx.userId,
      })
      .select("*")
      .single();
    if (aErr) throw aErr;

    // Persist findings + verified verbatim evidence spans
    for (const f of result.analysis.findings) {
      const { data: findingRow, error: fErr } = await supabase
        .from("findings")
        .insert({
          organization_id: ctx.organizationId,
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
        .single();
      if (fErr) throw fErr;

      if (f.evidence.length > 0) {
        const evidenceRows = f.evidence.map((ev) => ({
          organization_id: ctx.organizationId,
          finding_id: findingRow.id,
          message_id: firstInbound.id,
          quote_text: ev.text,
          start_offset: ev.start,
          end_offset: ev.end,
          match_type: "exact",
          is_non_english: Boolean(ev.isNonEnglish),
          english_gloss: ev.englishGloss ?? null,
        }));
        const { error: evErr } = await supabase.from("evidence").insert(evidenceRows);
        if (evErr) throw evErr;
      }
    }

    // Update request latest pointer, language & status
    await supabase
      .from("requests")
      .update({
        latest_analysis_id: analysisRow.id,
        detected_language: result.analysis.detectedLanguage,
        status: "needs_review",
      })
      .eq("id", reqRow.id)
      .eq("organization_id", ctx.organizationId);

    // Notify leads when all findings are clear enough for brief review or conflicts exist
    const hasConflicts = result.analysis.conflicts.length > 0;
    const allConfirmed =
      result.analysis.findings.length > 0 &&
      result.analysis.findings.every((f) => f.status === "confirmed");
    if (hasConflicts || allConfirmed) {
      const leads = await getOrgLeadRecipientIds(supabase, ctx.organizationId);
      await emitNotifications(supabase, {
        organizationId: ctx.organizationId,
        recipientUserIds: leads,
        type: hasConflicts ? "conflict_detected" : "brief_ready",
        title: hasConflicts
          ? `Conflict detected: ${reqRow.title}`
          : `Brief ready: ${reqRow.title}`,
        body: hasConflicts
          ? `${result.analysis.conflicts.length} contradiction(s) need review.`
          : "All extracted findings are confirmed and backed by quotes.",
        linkPath: `/app/requests/${reqRow.id}`,
      });
    }

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "request",
      entityId: reqRow.id,
      action: "analysis.completed",
      diffPayload: {
        version: nextVersion,
        engineUsed: result.engineUsed,
        findingsCount: result.analysis.findings.length,
        fallbackUsed: result.fallbackUsed,
      },
    });

    return apiSuccess(
      {
        analysisId: analysisRow.id,
        version: nextVersion,
        engineUsed: result.engineUsed,
        fallbackUsed: result.fallbackUsed,
        findingsCount: result.analysis.findings.length,
      },
      buildMeta(requestId, startedAt, {
        engineUsed: result.engineUsed,
        fallbackUsed: result.fallbackUsed,
        requiresManualReview: true,
        ...(result.model ? { model: result.model } : {}),
      }),
      201
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
