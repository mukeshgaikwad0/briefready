import { z } from "zod";
import type { BriefSection } from "@/types/briefready";

export const ProjectStatusSchema = z.enum([
  "scoping",
  "active",
  "on_hold",
  "completed",
  "cancelled",
]);
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>;

export const ConvertRequestToProjectSchema = z.object({
  projectName: z.string().trim().min(2).max(160).optional(),
  approvedBudget: z.number().nonnegative().max(100_000_000).optional(),
  currency: z.string().trim().min(3).max(6).default("USD"),
  targetLaunchDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional(),
  lockInitialBrief: z.boolean().default(true),
});

export const UpdateProjectSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  status: ProjectStatusSchema.optional(),
  approvedBudget: z.number().nonnegative().max(100_000_000).nullable().optional(),
  currency: z.string().trim().min(3).max(6).optional(),
  targetLaunchDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .nullable()
    .optional(),
});

export const CreateBriefVersionSchema = z.object({
  title: z.string().trim().min(2).max(160),
  changeSummary: z.string().trim().min(2).max(400),
  sections: z
    .array(
      z.object({
        id: z.string(),
        key: z.string(),
        title: z.string(),
        content: z.string(),
        isTbc: z.boolean(),
        confirmedCount: z.number().int().nonnegative(),
        excludedCount: z.number().int().nonnegative(),
        editedByUser: z.boolean().optional(),
      })
    )
    .min(1),
  checklist: z
    .array(
      z.object({
        id: z.string(),
        text: z.string(),
        category: z.string(),
        checked: z.boolean(),
        addedByUser: z.boolean().optional(),
      })
    )
    .default([]),
  lockVersion: z.boolean().default(false),
});

export const RetentionPolicySchema = z.object({
  requestRetentionDays: z.number().int().min(30).max(3650).default(365),
  webhookRetentionDays: z.number().int().min(7).max(365).default(30),
  autoPurgeArchived: z.boolean().default(false),
});

export interface ScopeChangeEntry {
  sectionKey: string;
  sectionTitle: string;
  changeType: "added" | "removed" | "modified" | "confirmed_change";
  previousContent?: string;
  newContent?: string;
}

/**
 * Deterministic scope-change diff between two versioned project briefs.
 * Preserves history without overwriting previously approved brief versions.
 */
export function diffBriefVersions(
  previousSections: Array<{ key: string; title: string; content: string; isTbc?: boolean }>,
  nextSections: Array<{ key: string; title: string; content: string; isTbc?: boolean }>
): ScopeChangeEntry[] {
  const changes: ScopeChangeEntry[] = [];
  const prevMap = new Map(previousSections.map((s) => [s.key, s]));
  const nextMap = new Map(nextSections.map((s) => [s.key, s]));

  for (const next of nextSections) {
    const prev = prevMap.get(next.key);
    if (!prev) {
      changes.push({
        sectionKey: next.key,
        sectionTitle: next.title,
        changeType: "added",
        newContent: next.content,
      });
    } else if (prev.content.trim() !== next.content.trim()) {
      changes.push({
        sectionKey: next.key,
        sectionTitle: next.title,
        changeType: prev.isTbc && !next.isTbc ? "confirmed_change" : "modified",
        previousContent: prev.content,
        newContent: next.content,
      });
    }
  }

  for (const prev of previousSections) {
    if (!nextMap.has(prev.key)) {
      changes.push({
        sectionKey: prev.key,
        sectionTitle: prev.title,
        changeType: "removed",
        previousContent: prev.content,
      });
    }
  }

  return changes;
}

/**
 * Pure Markdown serializer for a versioned project brief snapshot.
 */
export function renderVersionedBriefMarkdown(params: {
  projectName: string;
  briefTitle: string;
  versionNumber: number;
  isLocked: boolean;
  approvedBudget?: number | null;
  currency?: string;
  targetLaunchDate?: string | null;
  sections: Array<{ title: string; content: string; isTbc?: boolean }>;
  checklist?: Array<{ text: string; checked: boolean }>;
  createdAt: string;
}): string {
  const lines: string[] = [
    `# ${params.projectName} — ${params.briefTitle}`,
    ``,
    `> **Brief Version:** v${params.versionNumber} (${params.isLocked ? "Approved / Locked" : "Draft"})  `,
    `> **Generated:** ${new Date(params.createdAt).toLocaleDateString()}`,
    params.approvedBudget != null
      ? `> **Approved Budget:** ${params.currency || "USD"} ${params.approvedBudget.toLocaleString()}`
      : `> **Approved Budget:** To be confirmed`,
    params.targetLaunchDate
      ? `> **Target Launch:** ${params.targetLaunchDate}`
      : `> **Target Launch:** To be confirmed`,
    ``,
    `---`,
    ``,
  ];

  for (const sec of params.sections) {
    lines.push(`## ${sec.title}${sec.isTbc ? " *(To be confirmed)*" : ""}`);
    lines.push(``);
    lines.push(sec.content || "To be confirmed");
    lines.push(``);
  }

  if (params.checklist && params.checklist.length > 0) {
    lines.push(`## Scope Checklist`);
    lines.push(``);
    for (const item of params.checklist) {
      lines.push(`- [${item.checked ? "x" : " "}] ${item.text}`);
    }
    lines.push(``);
  }

  lines.push(`---`);
  lines.push(`*Exported from BriefReady Agency Platform. Preserved version snapshot.*`);
  return lines.join("\n");
}

export interface AgencyAnalyticsInput {
  requests: Array<{
    status: string;
    detected_language?: string;
    channel?: string;
    created_at: string;
  }>;
  projects: Array<{ status: string; approved_budget?: number | null }>;
  analysesCount: number;
  conflictsCount: number;
  unresolvedConflictsCount: number;
}

export function computeAgencyAnalytics(input: AgencyAnalyticsInput) {
  const totalRequests = input.requests.length;
  const approvedOrConverted = input.requests.filter(
    (r) => r.status === "approved" || r.status === "converted"
  ).length;

  const statusBreakdown: Record<string, number> = {};
  const channelBreakdown: Record<string, number> = {};
  const languageBreakdown: Record<string, number> = { en: 0, hinglish: 0 };

  for (const r of input.requests) {
    statusBreakdown[r.status] = (statusBreakdown[r.status] ?? 0) + 1;
    const ch = r.channel || "manual";
    channelBreakdown[ch] = (channelBreakdown[ch] ?? 0) + 1;
    const lang = r.detected_language === "hinglish" ? "hinglish" : "en";
    languageBreakdown[lang] = (languageBreakdown[lang] ?? 0) + 1;
  }

  const projectStatusBreakdown: Record<string, number> = {};
  let totalApprovedBudget = 0;
  for (const p of input.projects) {
    projectStatusBreakdown[p.status] = (projectStatusBreakdown[p.status] ?? 0) + 1;
    if (typeof p.approved_budget === "number" && Number.isFinite(p.approved_budget)) {
      totalApprovedBudget += p.approved_budget;
    }
  }

  return {
    summary: {
      totalRequests,
      totalProjects: input.projects.length,
      approvedOrConverted,
      conversionRatePct:
        totalRequests > 0 ? Math.round((approvedOrConverted / totalRequests) * 100) : 0,
      totalAnalyses: input.analysesCount,
      totalConflicts: input.conflictsCount,
      unresolvedConflicts: input.unresolvedConflictsCount,
      totalApprovedBudget,
    },
    statusBreakdown,
    channelBreakdown,
    languageBreakdown,
    projectStatusBreakdown,
  };
}

/**
 * Strips raw confidential fields from structured log payloads (defense-in-depth).
 */
export function redactLogPayload(
  payload: Record<string, unknown>
): Record<string, unknown> {
  const blocked = new Set([
    "body_immutable",
    "body",
    "clientText",
    "replyText",
    "accessToken",
    "webhookSecret",
    "verifyToken",
    "encrypted_credentials",
    "apiKey",
  ]);
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    safe[k] = blocked.has(k) ? "[REDACTED]" : v;
  }
  return safe;
}

export type { BriefSection };
