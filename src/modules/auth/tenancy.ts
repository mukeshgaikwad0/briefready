import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, OrgRole } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type { OrgRole };

export interface VerifiedOrgContext {
  userId: string;
  organizationId: string;
  role: OrgRole;
}

export class AuthorizationError extends Error {
  readonly status: number;
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN" | "INVALID_ORG_ID";

  constructor(
    code: AuthorizationError["code"],
    message: string,
    status: number
  ) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
    this.status = status;
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ROLE_RANK: Record<OrgRole, number> = {
  viewer: 1,
  member: 2,
  manager: 3,
  admin: 4,
  owner: 5,
};

/**
 * Mandatory server-side tenancy guard.
 * Never trusts a frontend-supplied organizationId until membership is confirmed
 * against `organization_members` under the caller's authenticated Supabase JWT.
 *
 * Accepts an optional injected Supabase client for deterministic server tests.
 */
export async function requireOrgMember(
  organizationId: string,
  clientOverride?: SupabaseClient<Database>
): Promise<VerifiedOrgContext> {
  if (!UUID_REGEX.test(organizationId)) {
    throw new AuthorizationError(
      "INVALID_ORG_ID",
      "Invalid organization identifier.",
      400
    );
  }

  const supabase =
    clientOverride ??
    ((await createSupabaseServerClient()) as unknown as SupabaseClient<Database>);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new AuthorizationError(
      "UNAUTHENTICATED",
      "Authentication required.",
      401
    );
  }

  const { data: membership, error: memberError } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .maybeSingle();

  const roleValue = (membership as { role?: OrgRole } | null)?.role;
  if (memberError || !roleValue) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "You do not have access to this organization.",
      403
    );
  }

  return {
    userId: user.id,
    organizationId,
    role: roleValue,
  };
}

/**
 * Verifies both org membership AND minimum required RBAC role.
 */
export async function requireOrgRole(
  organizationId: string,
  minRole: OrgRole,
  clientOverride?: SupabaseClient<Database>
): Promise<VerifiedOrgContext> {
  const ctx = await requireOrgMember(organizationId, clientOverride);
  if (ROLE_RANK[ctx.role] < ROLE_RANK[minRole]) {
    throw new AuthorizationError(
      "FORBIDDEN",
      `This action requires at least the "${minRole}" role.`,
      403
    );
  }
  return ctx;
}
