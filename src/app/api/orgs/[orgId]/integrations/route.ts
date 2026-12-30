import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import { encryptCredentials, hashToken, maskSecret } from "@/modules/integrations/crypto";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreateIntegrationSchema = z.object({
  provider: z.enum(["email_resend", "email_postmark", "whatsapp_meta"]),
  displayAddress: z.string().trim().min(2).max(160),
  webhookSecret: z.string().trim().min(8).max(256),
  verifyToken: z.string().trim().max(256).optional(),
  accessToken: z.string().trim().max(1024).optional(),
  phoneNumberId: z.string().trim().max(80).optional(),
});

/**
 * GET /api/orgs/[orgId]/integrations
 * Returns ONLY non-secret metadata & masked hints — never returns raw tokens or ciphertext.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const ctx = await requireOrgRole(orgId, "admin");
    const supabase = (await createSupabaseServerClient()) as any;

    const { data, error } = await supabase
      .from("integrations")
      .select("id, provider, status, display_address, config_json, created_at, updated_at")
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const integrations = (data ?? []).map((i: any) => ({
      id: i.id,
      provider: i.provider,
      status: i.status,
      display_address: i.display_address,
      phone_number_id: i.config_json?.phoneNumberId ?? null,
      token_hint: i.config_json?.tokenHint ?? null,
      webhook_path:
        i.provider === "whatsapp_meta"
          ? `/api/webhooks/whatsapp/${i.id}`
          : `/api/webhooks/email/${i.id}`,
      created_at: i.created_at,
    }));

    return apiSuccess({ integrations }, buildMeta(requestId, startedAt));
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
    const ctx = await requireOrgRole(orgId, "admin");
    const parsed = CreateIntegrationSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const encrypted = encryptCredentials({
      webhookSecret: parsed.webhookSecret,
      ...(parsed.verifyToken ? { verifyToken: parsed.verifyToken } : {}),
      ...(parsed.accessToken ? { accessToken: parsed.accessToken } : {}),
    });

    const { data: created, error } = await supabase
      .from("integrations")
      .insert({
        organization_id: ctx.organizationId,
        provider: parsed.provider,
        status: "active",
        display_address: parsed.displayAddress,
        encrypted_credentials: `\\x${encrypted.toString("hex")}`,
        webhook_secret_hash: hashToken(parsed.webhookSecret),
        config_json: {
          phoneNumberId: parsed.phoneNumberId ?? null,
          tokenHint: maskSecret(parsed.accessToken ?? parsed.webhookSecret),
        },
      })
      .select("id, provider, status, display_address, created_at")
      .single();
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "integration",
      entityId: created.id,
      action: `integration.${parsed.provider}_configured`,
      diffPayload: { displayAddress: parsed.displayAddress },
    });

    return apiSuccess(
      {
        integration: {
          ...created,
          webhook_path:
            parsed.provider === "whatsapp_meta"
              ? `/api/webhooks/whatsapp/${created.id}`
              : `/api/webhooks/email/${created.id}`,
        },
      },
      buildMeta(requestId, startedAt),
      201
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
