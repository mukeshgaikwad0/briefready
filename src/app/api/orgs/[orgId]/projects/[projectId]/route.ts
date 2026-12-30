import { NextRequest } from "next/server";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgMember, requireOrgRole } from "@/modules/auth/tenancy";
import {
  diffBriefVersions,
  UpdateProjectSchema,
} from "@/modules/projects/service";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string; projectId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, projectId } = await context.params;
    const ctx = await requireOrgMember(orgId);
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: project, error: pErr } = await supabase
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();
    if (pErr) throw pErr;
    if (!project) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "Project not found.",
        status: 404,
        meta: buildMeta(requestId, startedAt),
      });
    }

    const [briefsRes, activityRes, profilesRes] = await Promise.all([
      supabase
        .from("project_briefs")
        .select("*")
        .eq("project_id", project.id)
        .eq("organization_id", ctx.organizationId)
        .order("version_number", { ascending: false }),
      supabase
        .from("activity_logs")
        .select("id, actor_user_id, entity_type, entity_id, action, diff_payload, created_at")
        .eq("organization_id", ctx.organizationId)
        .eq("entity_id", project.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("profiles").select("id, full_name"),
    ]);

    const profileMap = new Map<string, string>();
    for (const p of profilesRes.data ?? []) {
      profileMap.set(p.id, p.full_name || "Team Member");
    }

    const briefs = briefsRes.data ?? [];
    // Compute scope-change diff between latest two versions
    const scopeChanges =
      briefs.length >= 2
        ? diffBriefVersions(
            briefs[1].sections_json ?? [],
            briefs[0].sections_json ?? []
          )
        : [];

    const activity = (activityRes.data ?? []).map((a: any) => ({
      ...a,
      actor_name: a.actor_user_id ? profileMap.get(a.actor_user_id) ?? "Team Member" : "System",
    }));

    return apiSuccess(
      { project, briefs, scopeChanges, activity },
      buildMeta(requestId, startedAt)
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; projectId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, projectId } = await context.params;
    const ctx = await requireOrgRole(orgId, "member");
    const parsed = UpdateProjectSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const patch: Record<string, unknown> = {};
    if (parsed.name !== undefined) patch.name = parsed.name;
    if (parsed.status !== undefined) patch.status = parsed.status;
    if (parsed.approvedBudget !== undefined) patch.approved_budget = parsed.approvedBudget;
    if (parsed.currency !== undefined) patch.currency = parsed.currency;
    if (parsed.targetLaunchDate !== undefined) patch.target_launch_date = parsed.targetLaunchDate;

    const { data: updated, error } = await supabase
      .from("projects")
      .update(patch)
      .eq("id", projectId)
      .eq("organization_id", ctx.organizationId)
      .select("*")
      .single();
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "project",
      entityId: projectId,
      action: parsed.status ? `project.status.${parsed.status}` : "project.updated",
      diffPayload: patch,
    });

    return apiSuccess({ project: updated }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
