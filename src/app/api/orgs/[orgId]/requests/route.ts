import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError, loadInboxRowsForOrg } from "@/lib/workspace-api";
import { requireOrgMember } from "@/modules/auth/tenancy";
import { createOrgRequestWithInitialMessage } from "@/modules/tenancy/service";
import { filterInboxRequests, type InboxFilterKey } from "@/modules/workspace/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const ctx = await requireOrgMember(orgId);
    const supabase = (await createSupabaseServerClient()) as any;

    const filter = (request.nextUrl.searchParams.get("filter") || "all") as InboxFilterKey;
    const search = request.nextUrl.searchParams.get("q") || "";

    const allRows = await loadInboxRowsForOrg(supabase, ctx.organizationId);
    const filtered = filterInboxRequests(allRows, filter, ctx.userId, search);

    return apiSuccess(
      { requests: filtered, total_org_requests: allRows.length },
      buildMeta(requestId, startedAt)
    );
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
    const created = await createOrgRequestWithInitialMessage(orgId, body, supabase);
    return apiSuccess(created, buildMeta(requestId, startedAt), 201);
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
