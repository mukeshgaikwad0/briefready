import crypto from "crypto";
import { z } from "zod";

export const PORTAL_LIMITS = {
  MAX_BODY_BYTES: 32 * 1024, // 32 KB
  MIN_DWELL_MS: 1_500, // Reject instant bot submits (<1.5s)
  MAX_SUBMISSIONS_PER_WINDOW: 5,
  RATE_WINDOW_MS: 10 * 60 * 1000, // 10 minutes per IP+org
} as const;

export const OrgSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/,
    "Invalid organization portal URL."
  );

export const PublicPortalSubmissionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your full name (at least 2 characters).")
    .max(120, "Name must be 120 characters or fewer."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(200),
  company: z
    .string()
    .trim()
    .max(120, "Company name must be 120 characters or fewer.")
    .optional()
    .or(z.literal("")),
  projectTitle: z
    .string()
    .trim()
    .min(3, "Please provide a short project title (at least 3 characters).")
    .max(160, "Project title must be 160 characters or fewer."),
  projectDescription: z
    .string()
    .trim()
    .min(30, "Please describe your project (at least 30 characters).")
    .max(8_000, "Project description must be 8,000 characters or fewer."),
  expectedDeliverables: z
    .string()
    .trim()
    .min(5, "Please list expected deliverables.")
    .max(3_000, "Expected deliverables must be 3,000 characters or fewer."),
  budgetRange: z
    .string()
    .trim()
    .max(120, "Budget range must be 120 characters or fewer.")
    .optional()
    .or(z.literal("")),
  preferredDeadline: z
    .string()
    .trim()
    .min(2, "Please share a preferred deadline (or write 'Flexible').")
    .max(160, "Preferred deadline must be 160 characters or fewer."),
  consentGiven: z.literal(true, {
    errorMap: () => ({
      message: "Please confirm consent before submitting your project request.",
    }),
  }),
  runAiAnalysis: z.boolean().default(true),
  // Anti-spam fields
  honeypot: z.string().max(200).optional().default(""),
  formStartedAt: z.number().int().positive().optional(),
});

export type PublicPortalSubmission = z.infer<typeof PublicPortalSubmissionSchema>;

/**
 * Formats the structured portal submission into a clean, verbatim, human-readable
 * immutable client message ready for BriefReady's AI scope extraction pipeline.
 */
export function formatPortalSubmissionMessage(input: PublicPortalSubmission): string {
  const lines: string[] = [
    `Project Title: ${input.projectTitle}`,
    `Client: ${input.name}${input.company ? ` (${input.company})` : ""}`,
    ``,
    `Project Description:`,
    input.projectDescription,
    ``,
    `Expected Deliverables:`,
    input.expectedDeliverables,
    ``,
    `Preferred Deadline: ${input.preferredDeadline}`,
  ];

  if (input.budgetRange && input.budgetRange.trim().length > 0) {
    lines.push(`Budget Range: ${input.budgetRange.trim()}`);
  }

  return lines.join("\n");
}

/**
 * Computes a deterministic SHA-256 fingerprint for duplicate submission prevention
 * (scoped to a single organization + client email + normalized title/description).
 */
export function computeSubmissionFingerprint(
  organizationId: string,
  input: Pick<
    PublicPortalSubmission,
    "email" | "projectTitle" | "projectDescription" | "expectedDeliverables"
  >
): string {
  const normalized = [
    organizationId,
    input.email.trim().toLowerCase(),
    input.projectTitle.trim().toLowerCase().replace(/\s+/g, " "),
    input.projectDescription.trim().toLowerCase().replace(/\s+/g, " "),
    input.expectedDeliverables.trim().toLowerCase().replace(/\s+/g, " "),
  ].join("|");

  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

export function sha256Hex(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * Short, non-sensitive public confirmation code derived from the request UUID or hash.
 */
export function formatConfirmationCode(fingerprintOrId: string): string {
  const clean = fingerprintOrId.replace(/[^a-f0-9]/gi, "").toUpperCase();
  return `BR-${clean.slice(0, 8)}`;
}

/**
 * Anti-spam guard combining honeypot check and minimum dwell time.
 */
export function detectPortalSpam(
  input: Pick<PublicPortalSubmission, "honeypot" | "formStartedAt">,
  nowMs: number = Date.now()
): { isSpam: boolean; reason?: "honeypot" | "too_fast" } {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { isSpam: true, reason: "honeypot" };
  }
  if (typeof input.formStartedAt === "number") {
    const elapsed = nowMs - input.formStartedAt;
    if (elapsed >= 0 && elapsed < PORTAL_LIMITS.MIN_DWELL_MS) {
      return { isSpam: true, reason: "too_fast" };
    }
  }
  return { isSpam: false };
}
