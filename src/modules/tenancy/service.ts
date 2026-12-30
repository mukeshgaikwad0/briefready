import "server-only";
import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { requireOrgMember, requireOrgRole, type OrgRole } from "@/modules/auth/tenancy";
import {
  AppendMessageSchema,
  AssignRequestSchema,
  CreateClientSchema,
  CreateOrganizationSchema,
  CreateRequestSchema,
  UuidSchema,
} from "./schemas";

/**
 * Multi-tenant data access services for core BriefReady entities.
 *
 * Security invariants enforced on EVERY operation:
 * 1. Caller's JWT membership & RBAC role are verified via `requireOrgMember`/`requireOrgRole`
 *    BEFORE touching any table — a frontend-supplied `organizationId` is never trusted.
 * 2. Every query explicitly scopes `.eq("organization_id", ctx.organizationId)` as
 *    defense-in-depth alongside PostgreSQL RLS and composite cross-tenant FKs.
 * 3. Inbound client messages are hashed (SHA-256) and immutable.
 * 4. Every state-changing action appends an audit record to `activity_logs`.
 */

type TypedSupabase = SupabaseClient<Database>;

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

export async function createAgencyOrganization(
  supabase: TypedSupabase,
  input: unknown
) {
  const parsed = CreateOrganizationSchema.parse(input);
  const { data: orgId, error } = await (supabase as any).rpc(
    "create_organization_with_owner",
    { p_name: parsed.name, p_slug: parsed.slug }
  );
  if (error) throw error;
  return { organizationId: orgId as string };
}

export async function listOrgClients(
  organizationId: string,
  supabase?: TypedSupabase
) {
  const ctx = await requireOrgMember(organizationId, supabase);
  const db = supabase!;
  const { data, error } = await db
    .from("clients")
    .select("*")
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function createOrgClient(
  organizationId: string,
  input: unknown,
  supabase: TypedSupabase
) {
  const ctx = await requireOrgRole(organizationId, "member", supabase);
  const parsed = CreateClientSchema.parse(input);

  const { data: client, error } = await (supabase as any)
    .from("clients")
    .insert({
      organization_id: ctx.organizationId,
      name: parsed.name,
      company: parsed.company ?? null,
      email: parsed.email ?? null,
      phone_e164: parsed.phone_e164 ?? null,
      preferred_channel: parsed.preferred_channel,
      notes: parsed.notes ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;

  await writeActivityLog(supabase, {
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    entityType: "client",
    entityId: client.id,
    action: "client.created",
    diffPayload: { name: parsed.name, email: parsed.email ?? null },
  });

  return client;
}

export async function createOrgRequestWithInitialMessage(
  organizationId: string,
  input: unknown,
  supabase: TypedSupabase
) {
  const ctx = await requireOrgRole(organizationId, "member", supabase);
  const parsed = CreateRequestSchema.parse(input);

  // Defense-in-depth: confirm clientId belongs to SAME organization
  if (parsed.clientId) {
    const { data: clientCheck, error: cErr } = await supabase
      .from("clients")
      .select("id")
      .eq("id", parsed.clientId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();
    if (cErr || !clientCheck) {
      throw new Error("Referenced client does not exist in this organization.");
    }
  }

  const { data: requestRow, error: rErr } = await (supabase as any)
    .from("requests")
    .insert({
      organization_id: ctx.organizationId,
      client_id: parsed.clientId ?? null,
      title: parsed.title,
      status: "new",
      priority: parsed.priority,
      detected_language: parsed.detectedLanguage,
      created_by: ctx.userId,
    })
    .select("*")
    .single();
  if (rErr) throw rErr;

  const { data: messageRow, error: mErr } = await (supabase as any)
    .from("messages")
    .insert({
      organization_id: ctx.organizationId,
      request_id: requestRow.id,
      direction: "inbound",
      channel: parsed.channel,
      body_immutable: parsed.initialMessageBody,
      body_hash_sha256: sha256(parsed.initialMessageBody),
      language_hint: parsed.detectedLanguage,
    })
    .select("*")
    .single();
  if (mErr) throw mErr;

  await writeActivityLog(supabase, {
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    entityType: "request",
    entityId: requestRow.id,
    action: "request.created",
    diffPayload: { title: parsed.title, channel: parsed.channel },
  });

  return { request: requestRow, initialMessage: messageRow };
}

export async function listOrgRequests(
  organizationId: string,
  supabase: TypedSupabase
) {
  const ctx = await requireOrgMember(organizationId, supabase);
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function appendOrgMessage(
  organizationId: string,
  input: unknown,
  supabase: TypedSupabase
) {
  const ctx = await requireOrgRole(organizationId, "member", supabase);
  const parsed = AppendMessageSchema.parse(input);

  const { data: msg, error } = await (supabase as any)
    .from("messages")
    .insert({
      organization_id: ctx.organizationId,
      request_id: parsed.requestId,
      direction: parsed.direction,
      channel: parsed.channel,
      external_message_id: parsed.externalMessageId ?? null,
      body_immutable: parsed.body,
      body_hash_sha256: sha256(parsed.body),
      language_hint: parsed.languageHint ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;

  await writeActivityLog(supabase, {
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    entityType: "message",
    entityId: msg.id,
    action: `message.${parsed.direction}`,
    diffPayload: { requestId: parsed.requestId, channel: parsed.channel },
  });

  return msg;
}

export async function assignOrgRequest(
  organizationId: string,
  input: unknown,
  supabase: TypedSupabase
) {
  // RBAC: assigning team members requires manager+
  const ctx = await requireOrgRole(organizationId, "manager", supabase);
  const parsed = AssignRequestSchema.parse(input);

  // Defense-in-depth: confirm assignee is a member of the SAME organization
  const { data: assigneeMembership, error: mErr } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", ctx.organizationId)
    .eq("user_id", parsed.assigneeUserId)
    .maybeSingle();
  if (mErr || !assigneeMembership) {
    throw new Error("Assignee is not a member of this organization.");
  }

  const { data: assignment, error } = await (supabase as any)
    .from("request_assignments")
    .insert({
      organization_id: ctx.organizationId,
      request_id: parsed.requestId,
      assignee_user_id: parsed.assigneeUserId,
      assigned_by: ctx.userId,
      is_primary: parsed.isPrimary,
    })
    .select("*")
    .single();
  if (error) throw error;

  await writeActivityLog(supabase, {
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    entityType: "request",
    entityId: parsed.requestId,
    action: "request.assigned",
    diffPayload: { assigneeUserId: parsed.assigneeUserId, isPrimary: parsed.isPrimary },
  });

  return assignment;
}

export async function listOrgActivityLogs(
  organizationId: string,
  supabase: TypedSupabase,
  entityId?: string
) {
  const ctx = await requireOrgMember(organizationId, supabase);
  let query = supabase
    .from("activity_logs")
    .select("*")
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (entityId) {
    UuidSchema.parse(entityId);
    query = query.eq("entity_id", entityId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function writeActivityLog(
  supabase: TypedSupabase,
  entry: {
    organizationId: string;
    actorUserId: string | null;
    entityType: string;
    entityId: string;
    action: string;
    diffPayload?: Record<string, unknown>;
  }
) {
  const { error } = await (supabase as any).from("activity_logs").insert({
    organization_id: entry.organizationId,
    actor_user_id: entry.actorUserId,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    action: entry.action,
    diff_payload: entry.diffPayload ?? {},
  });
  if (error) throw error;
}

export type { OrgRole };
