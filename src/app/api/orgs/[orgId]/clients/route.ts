import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgMember } from "@/modules/auth/tenancy";
import { createOrgClient } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const ctx = await requireOrgMember(orgId);
    const supabase = (await createSupabaseServerClient()) as any;

    const [clientsRes, reqsRes] = await Promise.all([
      supabase
        .from("clients")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false }),
      supabase
        .from("requests")
        .select("client_id")
        .eq("organization_id", ctx.organizationId),
    ]);
    if (clientsRes.error) throw clientsRes.error;

    const countMap = new Map<string, number>();
    for (const r of reqsRes.data ?? []) {
      if (r.client_id) countMap.set(r.client_id, (countMap.get(r.client_id) ?? 0) + 1);
    }

    const clients = (clientsRes.data ?? []).map((c: any) => ({
      ...c,
      request_count: countMap.get(c.id) ?? 0,
    }));

    return apiSuccess({ clients }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const supabase = (await createSupabaseServerClient()) as any;
    const body = await request.json();
    const client = await createOrgClient(orgId, body, supabase);
    return apiSuccess({ client }, buildMeta(requestId, startedAt), 201);
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
