import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import {
  CreateBriefVersionSchema,
  diffBriefVersions,
  renderVersionedBriefMarkdown,
} from "@/modules/projects/service";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/orgs/[orgId]/projects/[projectId]/briefs
 * Creates a NEW preserved brief version (never mutates locked historical versions)
 * and logs a deterministic scope-change diff in activity_logs.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; projectId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, projectId } = await context.params;
    const ctx = await requireOrgRole(orgId, "member");
    const parsed = CreateBriefVersionSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: project, error: pErr } = await supabase
      .from("projects")
      .select("id, name, approved_budget, currency, target_launch_date")
      .eq("id", projectId)
      .eq("organization_id", ctx.organizationId)
      .single();
    if (pErr) throw pErr;

    const { data: prevBrief } = await supabase
      .from("project_briefs")
      .select("version_number, sections_json")
      .eq("project_id", project.id)
      .eq("organization_id", ctx.organizationId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (prevBrief?.version_number ?? 0) + 1;
    const scopeChanges = prevBrief
      ? diffBriefVersions(prevBrief.sections_json ?? [], parsed.sections)
      : [];

    const markdown = renderVersionedBriefMarkdown({
      projectName: project.name,
      briefTitle: parsed.title,
      versionNumber: nextVersion,
      isLocked: parsed.lockVersion,
      approvedBudget: project.approved_budget,
      currency: project.currency,
      targetLaunchDate: project.target_launch_date,
      sections: parsed.sections,
      checklist: parsed.checklist,
      createdAt: new Date().toISOString(),
    });

    const { data: newBrief, error: bErr } = await supabase
      .from("project_briefs")
      .insert({
        organization_id: ctx.organizationId,
        project_id: project.id,
        version_number: nextVersion,
        title: parsed.title,
        sections_json: parsed.sections,
        checklist_json: parsed.checklist,
        markdown_snapshot: markdown,
        is_locked: parsed.lockVersion,
        edited_by: ctx.userId,
      })
      .select("*")
      .single();
    if (bErr) throw bErr;

    await supabase
      .from("projects")
      .update({ current_brief_id: newBrief.id })
      .eq("id", project.id)
      .eq("organization_id", ctx.organizationId);

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "project",
      entityId: project.id,
      action: `brief.version_${nextVersion}_created`,
      diffPayload: {
        changeSummary: parsed.changeSummary,
        changedSections: scopeChanges.map((c) => c.sectionKey),
        locked: parsed.lockVersion,
      },
    });

    return apiSuccess({ brief: newBrief, scopeChanges }, buildMeta(requestId, startedAt), 201);
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
