import { NextRequest } from "next/server";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { generateDeterministicBrief, buildBriefChecklist } from "@/lib/brief";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import {
  ConvertRequestToProjectSchema,
  renderVersionedBriefMarkdown,
} from "@/modules/projects/service";
import { writeActivityLog } from "@/modules/tenancy/service";
import type { Finding } from "@/types/briefready";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/orgs/[orgId]/requests/[reqId]/convert
 * Converts an approved (or brief_ready) request into a tracked Project with an
 * immutable approved Brief v1 snapshot built strictly from Confirmed evidence-backed findings.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; reqId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, reqId } = await context.params;
    const ctx = await requireOrgRole(orgId, "manager");
    const parsed = ConvertRequestToProjectSchema.parse(
      await request.json().catch(() => ({}))
    );
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: reqRow, error: rErr } = await supabase
      .from("requests")
      .select("*")
      .eq("id", reqId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();
    if (rErr) throw rErr;
    if (!reqRow) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "Request not found in this organization.",
        status: 404,
        meta: buildMeta(requestId, startedAt),
      });
    }

    if (reqRow.status === "converted") {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "This request has already been converted to a project.",
        status: 409,
        meta: buildMeta(requestId, startedAt),
      });
    }

    if (!["approved", "brief_ready"].includes(reqRow.status)) {
      return apiError({
        code: "VALIDATION_ERROR",
        message:
          "Only requests with status 'approved' or 'brief_ready' can be converted into a project.",
        status: 400,
        meta: buildMeta(requestId, startedAt),
      });
    }

    // Load findings + verified evidence from latest analysis to build Brief v1
    let findings: Finding[] = [];
    if (reqRow.latest_analysis_id) {
      const { data: fRows } = await supabase
        .from("findings")
        .select("*")
        .eq("analysis_id", reqRow.latest_analysis_id)
        .eq("organization_id", ctx.organizationId);

      const fIds = (fRows ?? []).map((f: any) => f.id);
      const { data: evRows } =
        fIds.length > 0
          ? await supabase
              .from("evidence")
              .select("*")
              .in("finding_id", fIds)
              .eq("organization_id", ctx.organizationId)
          : { data: [] };

      const evMap = new Map<string, any[]>();
      for (const e of evRows ?? []) {
        const list = evMap.get(e.finding_id) ?? [];
        list.push({
          id: e.id,
          text: e.quote_text,
          start: e.start_offset,
          end: e.end_offset,
          source: "original",
        });
        evMap.set(e.finding_id, list);
      }

      findings = (fRows ?? []).map((f: any) => ({
        id: f.id,
        title: f.title,
        detail: f.detail,
        category: f.category,
        status: f.status,
        evidence: evMap.get(f.id) ?? [],
        addedByUser: f.added_by_user,
      }));
    }

    const projectName = parsed.projectName || reqRow.title;
    const sections = generateDeterministicBrief(projectName, findings);
    const checklist = buildBriefChecklist(findings);
    const nowIso = new Date().toISOString();

    const markdown = renderVersionedBriefMarkdown({
      projectName,
      briefTitle: "Approved Scope Brief",
      versionNumber: 1,
      isLocked: parsed.lockInitialBrief,
      approvedBudget: parsed.approvedBudget ?? null,
      currency: parsed.currency,
      targetLaunchDate: parsed.targetLaunchDate ?? null,
      sections,
      checklist,
      createdAt: nowIso,
    });

    // 1. Create project
    const { data: project, error: pErr } = await supabase
      .from("projects")
      .insert({
        organization_id: ctx.organizationId,
        client_id: reqRow.client_id,
        origin_request_id: reqRow.id,
        name: projectName,
        status: "scoping",
        approved_budget: parsed.approvedBudget ?? null,
        currency: parsed.currency,
        target_launch_date: parsed.targetLaunchDate ?? null,
      })
      .select("*")
      .single();
    if (pErr) throw pErr;

    // 2. Create preserved Brief v1 snapshot
    const { data: brief, error: bErr } = await supabase
      .from("project_briefs")
      .insert({
        organization_id: ctx.organizationId,
        project_id: project.id,
        analysis_id: reqRow.latest_analysis_id,
        version_number: 1,
        title: "Approved Scope Brief",
        sections_json: sections,
        checklist_json: checklist,
        markdown_snapshot: markdown,
        is_locked: parsed.lockInitialBrief,
        edited_by: ctx.userId,
      })
      .select("id, version_number, is_locked, created_at")
      .single();
    if (bErr) throw bErr;

    // 3. Link current_brief_id + mark request converted
    await Promise.all([
      supabase
        .from("projects")
        .update({ current_brief_id: brief.id })
        .eq("id", project.id)
        .eq("organization_id", ctx.organizationId),
      supabase
        .from("requests")
        .update({ status: "converted" })
        .eq("id", reqRow.id)
        .eq("organization_id", ctx.organizationId),
    ]);

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "project",
      entityId: project.id,
      action: "project.converted_from_request",
      diffPayload: {
        originRequestId: reqRow.id,
        briefVersion: 1,
        locked: parsed.lockInitialBrief,
      },
    });

    return apiSuccess({ project, brief }, buildMeta(requestId, startedAt), 201);
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
