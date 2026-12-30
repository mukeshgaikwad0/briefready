import { z } from "zod";
import type { OrgRole } from "@/lib/supabase/database.types";

export const INVITE_EXPIRY_DAYS = 7;

export const InviteMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
  role: z.enum(["admin", "manager", "member", "viewer"]),
});

export const AcceptInviteSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token.").max(200),
});

export const UpdateMemberRoleSchema = z.object({
  role: z.enum(["owner", "admin", "manager", "member", "viewer"]),
});

export const InternalCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(5000, "Comment must be 5,000 characters or fewer."),
  mentionedUserIds: z.array(z.string().uuid()).max(20).optional().default([]),
});

export const ROLE_RANK: Record<OrgRole, number> = {
  viewer: 1,
  member: 2,
  manager: 3,
  admin: 4,
  owner: 5,
};

/**
 * Pure RBAC guard verifying whether `actorRole` is allowed to assign or change
 * a member from `targetCurrentRole` to `targetNewRole`.
 * Prevents privilege escalation (e.g., an admin promoting themselves to owner).
 */
export function canManageMemberRole(params: {
  actorRole: OrgRole;
  targetCurrentRole: OrgRole;
  targetNewRole: OrgRole;
  remainingOwnersCount: number;
}): { allowed: boolean; reason?: string } {
  const { actorRole, targetCurrentRole, targetNewRole, remainingOwnersCount } = params;

  if (ROLE_RANK[actorRole] < ROLE_RANK.admin) {
    return { allowed: false, reason: "Only owners and admins can manage roles." };
  }

  // Admins cannot touch owners or promote anyone to owner
  if (actorRole === "admin") {
    if (targetCurrentRole === "owner") {
      return { allowed: false, reason: "Only an owner can modify another owner." };
    }
    if (targetNewRole === "owner") {
      return { allowed: false, reason: "Only an owner can promote a member to owner." };
    }
  }

  // Last-owner safeguard
  if (
    targetCurrentRole === "owner" &&
    targetNewRole !== "owner" &&
    remainingOwnersCount <= 0
  ) {
    return {
      allowed: false,
      reason: "Cannot demote the last owner of the organization.",
    };
  }

  return { allowed: true };
}

export function isInvitationUsable(invite: {
  status: string;
  expires_at: string;
}): { usable: boolean; reason?: string } {
  if (invite.status !== "pending") {
    return { usable: false, reason: `Invitation is ${invite.status}.` };
  }
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    return { usable: false, reason: "Invitation has expired." };
  }
  return { usable: true };
}
