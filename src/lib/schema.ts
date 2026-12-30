import { z } from "zod";
import {
  AnalysisEngineModeSchema,
  FindingCategorySchema,
  FindingStatusSchema,
} from "@/types/briefready";

/**
 * Shared server-side input limits and validation rules for BriefReady APIs.
 * Aligned with src/types/briefready.ts so frontend and backend stay in sync.
 */
export const ANALYZE_LIMITS = {
  MIN_CLIENT_TEXT_CHARS: 30,
  MAX_CLIENT_TEXT_CHARS: 15_000,
  MAX_PROJECT_NAME_CHARS: 120,
  MAX_REQUEST_BODY_BYTES: 64 * 1024, // 64 KB hard payload cap
  MAX_FINDINGS: 30,
  MAX_QUOTES_PER_FINDING: 5,
  MAX_ITEMS_PER_DOMAIN: 15,
} as const;

export const ApiErrorCodeSchema = z.enum([
  "INVALID_CONTENT_TYPE",
  "INVALID_JSON",
  "PAYLOAD_TOO_LARGE",
  "VALIDATION_ERROR",
  "CONSENT_REQUIRED",
  "GEMINI_NOT_CONFIGURED",
  "GEMINI_TIMEOUT",
  "GEMINI_RATE_LIMITED",
  "GEMINI_AUTH_ERROR",
  "GEMINI_UPSTREAM_ERROR",
  "GEMINI_INVALID_OUTPUT",
  "INTERNAL_ERROR",
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

/**
 * The seven core requirement extraction domains required by the BriefReady AI engine.
 */
export const ExtractionDomainSchema = z.enum([
  "deliverables",
  "features",
  "constraints",
  "deadlines",
  "responsibilities",
  "design_requirements",
  "acceptance_criteria",
]);
export type ExtractionDomain = z.infer<typeof ExtractionDomainSchema>;

export const EXTRACTION_DOMAIN_LABELS: Record<ExtractionDomain, string> = {
  deliverables: "Deliverables",
  features: "Features",
  constraints: "Constraints",
  deadlines: "Deadlines",
  responsibilities: "Responsibilities",
  design_requirements: "Design Requirements",
  acceptance_criteria: "Acceptance Criteria",
};

export const AnalyzeRequestSchema = z.object({
  projectName: z
    .string()
    .trim()
    .max(
      ANALYZE_LIMITS.MAX_PROJECT_NAME_CHARS,
      `Project name must be ${ANALYZE_LIMITS.MAX_PROJECT_NAME_CHARS} characters or fewer.`
    )
    .optional(),
  clientText: z
    .string({
      required_error: "clientText is required.",
      invalid_type_error: "clientText must be a string.",
    })
    .trim()
    .min(
      ANALYZE_LIMITS.MIN_CLIENT_TEXT_CHARS,
      `Please provide at least ${ANALYZE_LIMITS.MIN_CLIENT_TEXT_CHARS} characters so verifiable evidence can be extracted.`
    )
    .max(
      ANALYZE_LIMITS.MAX_CLIENT_TEXT_CHARS,
      `Client message must not exceed ${ANALYZE_LIMITS.MAX_CLIENT_TEXT_CHARS} characters.`
    ),
  consentGiven: z.literal(true, {
    errorMap: () => ({
      message: "Explicit consent (consentGiven: true) is required before processing.",
    }),
  }),
  engineMode: AnalysisEngineModeSchema.default("smart"),
  sampleId: z.string().trim().max(64).optional(),
  allowFallback: z.boolean().default(true),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

/**
 * Raw quote returned by Gemini. NOTE: Any offset fields are intentionally NOT
 * accepted from the model — deterministic server code calculates `{ start, end }`.
 */
export const GeminiRawQuoteSchema = z
  .object({
    text: z.string().trim().min(1).max(600),
    isNonEnglish: z.boolean().optional(),
    englishGloss: z.string().trim().max(400).optional(),
  })
  .strict();

export const GeminiRawItemSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    detail: z.string().trim().min(2).max(600),
    category: FindingCategorySchema.optional(),
    status: FindingStatusSchema,
    quotes: z
      .array(GeminiRawQuoteSchema)
      .max(ANALYZE_LIMITS.MAX_QUOTES_PER_FINDING)
      .default([]),
    linkedQuestion: z.string().trim().max(320).optional(),
  })
  .strict();
export type GeminiRawItem = z.infer<typeof GeminiRawItemSchema>;

/**
 * Strict 7-domain structured JSON contract required from Gemini.
 * Rejects unknown keys or incomplete payloads missing required domain arrays.
 */
export const GeminiStructuredExtractionSchema = z
  .object({
    projectName: z.string().trim().min(2).max(ANALYZE_LIMITS.MAX_PROJECT_NAME_CHARS).optional(),
    detectedLanguage: z.enum(["en", "hinglish"]),
    hinglishTerms: z.array(z.string().trim().max(40)).max(25).default([]),
    deliverables: z.array(GeminiRawItemSchema).max(ANALYZE_LIMITS.MAX_ITEMS_PER_DOMAIN),
    features: z.array(GeminiRawItemSchema).max(ANALYZE_LIMITS.MAX_ITEMS_PER_DOMAIN),
    constraints: z.array(GeminiRawItemSchema).max(ANALYZE_LIMITS.MAX_ITEMS_PER_DOMAIN),
    deadlines: z.array(GeminiRawItemSchema).max(ANALYZE_LIMITS.MAX_ITEMS_PER_DOMAIN),
    responsibilities: z.array(GeminiRawItemSchema).max(ANALYZE_LIMITS.MAX_ITEMS_PER_DOMAIN),
    design_requirements: z.array(GeminiRawItemSchema).max(ANALYZE_LIMITS.MAX_ITEMS_PER_DOMAIN),
    acceptance_criteria: z.array(GeminiRawItemSchema).max(ANALYZE_LIMITS.MAX_ITEMS_PER_DOMAIN),
  })
  .strict();
export type GeminiStructuredExtraction = z.infer<typeof GeminiStructuredExtractionSchema>;

/**
 * Legacy flat schema preserved for backwards compatibility with existing imports.
 */
export const GeminiRawFindingSchema = z.object({
  title: z.string().min(2).max(120),
  detail: z.string().min(2).max(600),
  category: FindingCategorySchema,
  status: FindingStatusSchema,
  quotes: z.array(GeminiRawQuoteSchema).max(ANALYZE_LIMITS.MAX_QUOTES_PER_FINDING).default([]),
  linkedQuestion: z.string().max(320).optional(),
});

export const GeminiAnalyzeOutputSchema = z.object({
  projectName: z.string().min(2).max(ANALYZE_LIMITS.MAX_PROJECT_NAME_CHARS).optional(),
  detectedLanguage: z.enum(["en", "hinglish"]).default("en"),
  hinglishTerms: z.array(z.string().max(40)).max(20).default([]),
  findings: z
    .array(GeminiRawFindingSchema)
    .min(1, "Model returned zero findings.")
    .max(ANALYZE_LIMITS.MAX_FINDINGS),
});
export type GeminiAnalyzeOutput = z.infer<typeof GeminiAnalyzeOutputSchema>;

/**
 * Verified extraction item with deterministic character positions calculated in code.
 */
export interface VerifiedQuote {
  id: string;
  text: string;
  start: number;
  end: number;
  matchType: "exact" | "case_insensitive" | "whitespace_normalized";
  source: "original";
  isNonEnglish?: boolean;
  englishGloss?: string;
}

export interface VerifiedExtractionItem {
  id: string;
  domain: ExtractionDomain;
  title: string;
  detail: string;
  category: z.infer<typeof FindingCategorySchema>;
  status: z.infer<typeof FindingStatusSchema>;
  originalAiStatus: z.infer<typeof FindingStatusSchema>;
  statusDowngraded: boolean;
  downgradeReason?: string;
  evidence: VerifiedQuote[];
  linkedQuestion?: string;
  requiresManualReview: true;
}

export interface ValidationReport {
  totalItemsEvaluated: number;
  verifiedQuotesCount: number;
  rejectedQuotesCount: number;
  downgradedConfirmed: number;
  downgradedUnclearToMissing: number;
  promptInjectionSignals: string[];
  manualReviewNotice: string;
  warnings: string[];
}

export interface VerifiedStructuredExtraction {
  projectName?: string;
  detectedLanguage: "en" | "hinglish";
  hinglishTerms: string[];
  domains: Record<ExtractionDomain, VerifiedExtractionItem[]>;
  validationReport: ValidationReport;
}

export const ApiFieldErrorSchema = z.object({
  field: z.string(),
  message: z.string(),
});
export type ApiFieldError = z.infer<typeof ApiFieldErrorSchema>;

export const ApiMetaSchema = z.object({
  requestId: z.string(),
  timestamp: z.string(),
  durationMs: z.number().nonnegative(),
  engineRequested: AnalysisEngineModeSchema.optional(),
  engineUsed: z.enum(["gemini", "rules_only"]).optional(),
  fallbackUsed: z.boolean().optional(),
  model: z.string().optional(),
  requiresManualReview: z.boolean().optional(),
});
export type ApiMeta = z.infer<typeof ApiMetaSchema>;

export const ReplyAnalyzeRequestSchema = z.object({
  projectName: z.string().trim().max(ANALYZE_LIMITS.MAX_PROJECT_NAME_CHARS).optional(),
  originalText: z
    .string({ required_error: "originalText is required." })
    .trim()
    .min(ANALYZE_LIMITS.MIN_CLIENT_TEXT_CHARS, "Original client message is too short.")
    .max(ANALYZE_LIMITS.MAX_CLIENT_TEXT_CHARS, "Original client message exceeds length limit."),
  replyText: z
    .string({ required_error: "replyText is required." })
    .trim()
    .min(15, "Please paste at least 15 characters of the client reply.")
    .max(10_000, "Client reply must not exceed 10,000 characters."),
  existingFindings: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        title: z.string().min(1).max(160),
        detail: z.string().min(1).max(800),
        category: FindingCategorySchema,
        status: FindingStatusSchema,
      })
    )
    .max(ANALYZE_LIMITS.MAX_FINDINGS)
    .default([]),
  consentGiven: z.literal(true, {
    errorMap: () => ({
      message: "Explicit consent (consentGiven: true) is required before checking a reply.",
    }),
  }),
  engineMode: AnalysisEngineModeSchema.default("smart"),
  allowFallback: z.boolean().default(true),
});
export type ReplyAnalyzeRequest = z.infer<typeof ReplyAnalyzeRequestSchema>;

export const GeminiRawConflictSchema = z
  .object({
    topic: z.string().trim().min(2).max(140),
    category: FindingCategorySchema,
    severity: z.enum(["high", "medium", "low"]),
    originalQuoteText: z.string().trim().min(1).max(600),
    replyQuoteText: z.string().trim().min(1).max(600),
    originalSummary: z.string().trim().min(2).max(400),
    replySummary: z.string().trim().min(2).max(400),
    explanation: z.string().trim().min(2).max(600),
    relatedFindingId: z.string().trim().max(120).optional(),
  })
  .strict();

export const GeminiRawReplyChangeSchema = z
  .object({
    type: z.enum(["resolved", "updated", "added", "contradiction"]),
    category: FindingCategorySchema,
    title: z.string().trim().min(2).max(140),
    beforeText: z.string().trim().max(400).optional(),
    afterText: z.string().trim().min(2).max(600),
    replyQuoteText: z.string().trim().min(1).max(600),
    relatedFindingId: z.string().trim().max(120).optional(),
  })
  .strict();

export const GeminiConflictOutputSchema = z
  .object({
    conflicts: z.array(GeminiRawConflictSchema).max(15),
    changes: z.array(GeminiRawReplyChangeSchema).max(25),
  })
  .strict();
export type GeminiConflictOutput = z.infer<typeof GeminiConflictOutputSchema>;

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: ApiFieldError[];
  };
  meta: ApiMeta;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
