import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgMember, requireOrgRole } from "@/modules/auth/tenancy";
import { emitNotifications, getOrgLeadRecipientIds } from "@/modules/notifications/service";
import { writeActivityLog } from "@/modules/tenancy/service";
import type { Finding } from "@/types/briefready";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UpdateRequestSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  status: z
    .enum([
      "new",
      "analyzing",
      "needs_review",
      "awaiting_client",
      "brief_ready",
      "conflict",
      "approved",
      "converted",
      "archived",
    ])
    .optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string; reqId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, reqId } = await context.params;
    const ctx = await requireOrgMember(orgId);
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: reqRow, error: rErr } = await supabase
      .from("requests")
      .select("*")
      .eq("id", reqId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();
    if (rErr) throw rErr;
    if (!reqRow) {
      return apiSuccess(null, buildMeta(requestId, startedAt), 404);
    }

    const [clientRes, msgsRes, assignRes, activityRes, profilesRes] =
      await Promise.all([
        reqRow.client_id
          ? supabase
              .from("clients")
              .select("*")
              .eq("id", reqRow.client_id)
              .eq("organization_id", ctx.organizationId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from("messages")
          .select("id, direction, channel, body_immutable, body_hash_sha256, language_hint, received_at")
          .eq("request_id", reqRow.id)
          .eq("organization_id", ctx.organizationId)
          .order("received_at", { ascending: true }),
        supabase
          .from("request_assignments")
          .select("id, assignee_user_id, is_primary, assigned_at")
          .eq("request_id", reqRow.id)
          .eq("organization_id", ctx.organizationId)
          .order("assigned_at", { ascending: false }),
        supabase
          .from("activity_logs")
          .select("id, actor_user_id, entity_type, entity_id, action, diff_payload, created_at")
          .eq("organization_id", ctx.organizationId)
          .eq("entity_id", reqRow.id)
          .order("created_at", { ascending: false })
          .limit(40),
        supabase.from("profiles").select("id, full_name"),
      ]);

    const profileMap = new Map<string, string>();
    for (const p of profilesRes.data ?? []) {
      profileMap.set(p.id, p.full_name || "Team Member");
    }

    // Load latest versioned analysis + findings + verbatim evidence
    let latest_analysis = null;
    if (reqRow.latest_analysis_id) {
      const { data: analysisRow } = await supabase
        .from("analyses")
        .select("*")
        .eq("id", reqRow.latest_analysis_id)
        .eq("organization_id", ctx.organizationId)
        .maybeSingle();

      if (analysisRow) {
        const { data: findingsRows } = await supabase
          .from("findings")
          .select("*")
          .eq("analysis_id", analysisRow.id)
          .eq("organization_id", ctx.organizationId)
          .order("created_at", { ascending: true });

        const findingIds = (findingsRows ?? []).map((f: any) => f.id);
        const evidenceRes =
          findingIds.length > 0
            ? await supabase
                .from("evidence")
                .select("*")
                .in("finding_id", findingIds)
                .eq("organization_id", ctx.organizationId)
            : { data: [] };

        const evMap = new Map<string, any[]>();
        for (const ev of evidenceRes.data ?? []) {
          const list = evMap.get(ev.finding_id) ?? [];
          list.push({
            id: ev.id,
            text: ev.quote_text,
            start: ev.start_offset,
            end: ev.end_offset,
            source: "original",
            isNonEnglish: ev.is_non_english,
            englishGloss: ev.english_gloss ?? undefined,
          });
          evMap.set(ev.finding_id, list);
        }

        const findings: Finding[] = (findingsRows ?? []).map((f: any) => ({
          id: f.id,
          title: f.title,
          detail: f.detail,
          category: f.category,
          status: f.status,
          evidence: evMap.get(f.id) ?? [],
          addedByUser: f.added_by_user,
          updatedFromReply: f.updated_from_reply,
          note: f.note ?? undefined,
        }));

        latest_analysis = {
          id: analysisRow.id,
          version_number: analysisRow.version_number,
          engine_used: analysisRow.engine_used,
          model_name: analysisRow.model_name,
          fallback_used: analysisRow.fallback_used,
          requires_manual_review: analysisRow.requires_manual_review,
          created_at: analysisRow.created_at,
          findings,
        };
      }
    }

    const messages = msgsRes.data ?? [];
    const assignments = (assignRes.data ?? []).map((a: any) => ({
      ...a,
      assignee_name: profileMap.get(a.assignee_user_id) ?? "Team Member",
    }));
    const activity = (activityRes.data ?? []).map((a: any) => ({
      ...a,
      actor_name: a.actor_user_id ? profileMap.get(a.actor_user_id) ?? "Team Member" : "System",
    }));

    return apiSuccess(
      {
        request: reqRow,
        client: clientRes.data ?? null,
        source_channel: messages[0]?.channel ?? "manual",
        messages,
        assignments,
        latest_analysis,
        activity,
      },
      buildMeta(requestId, startedAt)
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; reqId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, reqId } = await context.params;
    const ctx = await requireOrgRole(orgId, "member");
    const parsed = UpdateRequestSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: updated, error } = await supabase
      .from("requests")
      .update(parsed)
      .eq("id", reqId)
      .eq("organization_id", ctx.organizationId)
      .select("*")
      .single();
    if (error) throw error;

    if (parsed.status === "brief_ready") {
      const leads = await getOrgLeadRecipientIds(supabase, ctx.organizationId, ctx.userId);
      await emitNotifications(supabase, {
        organizationId: ctx.organizationId,
        recipientUserIds: leads,
        type: "brief_ready",
        title: `Project brief ready: ${updated.title}`,
        body: "All confirmed findings are ready for brief review.",
        linkPath: `/app/requests/${reqId}`,
      });
    } else if (parsed.status === "conflict") {
      const leads = await getOrgLeadRecipientIds(supabase, ctx.organizationId, ctx.userId);
      await emitNotifications(supabase, {
        organizationId: ctx.organizationId,
        recipientUserIds: leads,
        type: "conflict_detected",
        title: `Scope conflict flagged: ${updated.title}`,
        body: "Review contradictory requirements before confirming scope.",
        linkPath: `/app/requests/${reqId}`,
      });
    }

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "request",
      entityId: reqId,
      action: parsed.status
        ? `request.status.${parsed.status}`
        : "request.updated",
      diffPayload: parsed,
    });

    return apiSuccess({ request: updated }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
