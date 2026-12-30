import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { AuthorizationError } from "@/modules/auth/tenancy";
import { createAgencyOrganization } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      throw new AuthorizationError("UNAUTHENTICATED", "Authentication required.", 401);
    }

    const { data: memberships, error: mErr } = await supabase
      .from("organization_members")
      .select("organization_id, role, organizations(id, name, slug, plan_tier)")
      .eq("user_id", user.id);
    if (mErr) throw mErr;

    const orgs = (memberships ?? [])
      .map((m: any) => {
        const org = Array.isArray(m.organizations)
          ? m.organizations[0]
          : m.organizations;
        if (!org) return null;
        return {
          id: org.id,
          name: org.name,
          slug: org.slug,
          plan_tier: org.plan_tier,
          role: m.role,
        };
      })
      .filter(Boolean);

    return apiSuccess(
      { user: { id: user.id, email: user.email }, organizations: orgs },
      buildMeta(requestId, startedAt)
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const supabase = await createSupabaseServerClient();
    const body = await request.json();
    const created = await createAgencyOrganization(supabase as any, body);
    return apiSuccess(created, buildMeta(requestId, startedAt), 201);
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
