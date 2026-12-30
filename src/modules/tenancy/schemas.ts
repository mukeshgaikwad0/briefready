import { z } from "zod";

export const UuidSchema = z.string().uuid("Must be a valid UUID.");

export const OrgRoleSchema = z.enum(["owner", "admin", "manager", "member", "viewer"]);

export const CreateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/,
      "Slug must be 3–64 lowercase letters, numbers, or hyphens."
    ),
});

export const CreateClientSchema = z.object({
  name: z.string().trim().min(2).max(120),
  company: z.string().trim().max(120).optional(),
  email: z.string().trim().email().optional(),
  phone_e164: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{6,14}$/, "Phone must be valid E.164 format (e.g., +919876543210).")
    .optional(),
  preferred_channel: z.enum(["manual", "portal", "email", "whatsapp"]).default("manual"),
  notes: z.string().trim().max(2000).optional(),
});

export const CreateRequestSchema = z.object({
  title: z.string().trim().min(2).max(160),
  clientId: UuidSchema.optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  initialMessageBody: z.string().trim().min(10).max(15_000),
  channel: z.enum(["manual", "portal", "email", "whatsapp"]).default("manual"),
  detectedLanguage: z.enum(["en", "hinglish"]).default("en"),
});

export const AppendMessageSchema = z.object({
  requestId: UuidSchema,
  direction: z.enum(["inbound", "outbound_manual", "system"]),
  channel: z.enum(["manual", "portal", "email", "whatsapp"]),
  body: z.string().trim().min(1).max(15_000),
  externalMessageId: z.string().trim().max(255).optional(),
  languageHint: z.string().trim().max(16).optional(),
});

export const AssignRequestSchema = z.object({
  requestId: UuidSchema,
  assigneeUserId: UuidSchema,
  isPrimary: z.boolean().default(true),
});

export const UpdateMemberRoleSchema = z.object({
  memberId: UuidSchema,
  role: OrgRoleSchema,
});
