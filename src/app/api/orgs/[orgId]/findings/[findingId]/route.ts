import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import { writeActivityLog } from "@/modules/tenancy/service";
import { FindingCategorySchema, FindingStatusSchema } from "@/types/briefready";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UpdateFindingSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  detail: z.string().trim().min(2).max(600).optional(),
  category: FindingCategorySchema.optional(),
  status: FindingStatusSchema.optional(),
  note: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; findingId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, findingId } = await context.params;
    const ctx = await requireOrgRole(orgId, "member");
    const parsed = UpdateFindingSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    // App-layer evidence guardrail (also reinforced by DB trigger!)
    if (parsed.status === "confirmed") {
      const { count } = await supabase
        .from("evidence")
        .select("id", { count: "exact", head: true })
        .eq("finding_id", findingId)
        .eq("organization_id", ctx.organizationId);
      if ((count ?? 0) === 0) {
        throw new Error(
          "Cannot mark finding as Confirmed without at least one verified verbatim evidence quote."
        );
      }
    }

    const { data: updated, error } = await supabase
      .from("findings")
      .update({ ...parsed, updated_by: ctx.userId })
      .eq("id", findingId)
      .eq("organization_id", ctx.organizationId)
      .select("*")
      .single();
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "finding",
      entityId: findingId,
      action: "finding.updated",
      diffPayload: parsed,
    });

    return apiSuccess({ finding: updated }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
