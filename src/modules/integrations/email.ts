import path from "path";
import { z } from "zod";
import { verifyHmacSha256 } from "./crypto";

export const ALLOWED_ATTACHMENT_MIMES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB metadata cap
export const MAX_ATTACHMENTS_PER_EMAIL = 10;

export interface SafeAttachmentMeta {
  filename: string;
  contentType: string;
  sizeBytes: number;
  accepted: boolean;
  rejectionReason?: string;
}

export const InboundEmailAttachmentSchema = z.object({
  filename: z.string().max(255).optional().default("attachment"),
  contentType: z.string().max(120).optional().default("application/octet-stream"),
  sizeBytes: z.number().int().nonnegative().optional().default(0),
});

export const InboundEmailPayloadSchema = z.object({
  eventId: z.string().trim().min(1).max(255),
  messageId: z.string().trim().min(1).max(255),
  from: z.string().trim().min(3).max(320),
  to: z.string().trim().max(320).optional(),
  subject: z.string().trim().max(300).optional().default("Client Email Request"),
  textBody: z.string().max(50_000).optional().default(""),
  htmlBody: z.string().max(100_000).optional(),
  inReplyTo: z.string().trim().max(255).optional(),
  references: z.array(z.string().trim().max(255)).max(30).optional().default([]),
  receivedAt: z.string().optional(),
  attachments: z.array(InboundEmailAttachmentSchema).max(25).optional().default([]),
});

export type InboundEmailPayload = z.infer<typeof InboundEmailPayloadSchema>;

export interface NormalizedEmailMessage {
  idempotencyKey: string;
  externalMessageId: string;
  senderEmail: string;
  senderName: string;
  subject: string;
  bodyText: string;
  threadIds: string[];
  receivedAt: string;
  attachments: SafeAttachmentMeta[];
}

export function sanitizeFilename(raw: string): string {
  const base = path.basename(raw || "attachment");
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "attachment";
}

/**
 * Validates attachment metadata against strict MIME allowlist and size limit.
 * Never writes untrusted attachment bytes directly to disk or executes them.
 */
export function sanitizeAttachments(
  raw: Array<{ filename?: string; contentType?: string; sizeBytes?: number }>
): SafeAttachmentMeta[] {
  return raw.slice(0, MAX_ATTACHMENTS_PER_EMAIL).map((att) => {
    const filename = sanitizeFilename(att.filename ?? "attachment");
    const contentType = (att.contentType ?? "application/octet-stream").toLowerCase().trim();
    const sizeBytes = Math.max(0, att.sizeBytes ?? 0);

    if (/\.(exe|bat|cmd|sh|ps1|js|mjs|vbs|scr|dll)$/i.test(filename)) {
      return {
        filename,
        contentType,
        sizeBytes,
        accepted: false,
        rejectionReason: "Executable file extension blocked.",
      };
    }

    if (!ALLOWED_ATTACHMENT_MIMES.has(contentType)) {
      return {
        filename,
        contentType,
        sizeBytes,
        accepted: false,
        rejectionReason: `Unsupported MIME type: ${contentType}`,
      };
    }

    if (sizeBytes > MAX_ATTACHMENT_BYTES) {
      return {
        filename,
        contentType,
        sizeBytes,
        accepted: false,
        rejectionReason: `Exceeds ${MAX_ATTACHMENT_BYTES} byte limit.`,
      };
    }

    return { filename, contentType, sizeBytes, accepted: true };
  });
}

/**
 * Parses `"Maya Lin <maya@acme.com>"` or `"maya@acme.com"` safely.
 */
export function parseEmailSender(fromHeader: string): {
  email: string;
  name: string;
} {
  const angleMatch = fromHeader.match(/^(.*?)<([^>]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].replace(/["']/g, "").trim();
    const email = angleMatch[2].trim().toLowerCase();
    return {
      email,
      name: rawName || email.split("@")[0] || "Email Client",
    };
  }
  const email = fromHeader.trim().toLowerCase();
  return {
    email,
    name: email.split("@")[0] || "Email Client",
  };
}

function stripBasicHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function normalizeInboundEmail(
  payload: InboundEmailPayload
): NormalizedEmailMessage {
  const sender = parseEmailSender(payload.from);
  const body =
    payload.textBody.trim() ||
    (payload.htmlBody ? stripBasicHtml(payload.htmlBody) : "");

  const threadSet = new Set<string>();
  if (payload.inReplyTo) threadSet.add(payload.inReplyTo.trim());
  for (const ref of payload.references) {
    if (ref.trim()) threadSet.add(ref.trim());
  }

  return {
    idempotencyKey: `email:${payload.eventId}`,
    externalMessageId: payload.messageId,
    senderEmail: sender.email,
    senderName: sender.name,
    subject: payload.subject,
    bodyText: body.slice(0, 15_000) || "(Empty email body)",
    threadIds: [...threadSet],
    receivedAt: payload.receivedAt || new Date().toISOString(),
    attachments: sanitizeAttachments(payload.attachments),
  };
}

export function verifyEmailWebhookSignature(params: {
  rawBody: string;
  secret: string;
  signatureHeader: string | null;
}): boolean {
  if (!params.signatureHeader) return false;
  return verifyHmacSha256({
    rawBody: params.rawBody,
    secret: params.secret,
    signatureHeader: params.signatureHeader,
    prefix: params.signatureHeader.startsWith("sha256=") ? "sha256=" : undefined,
  });
}
