import { z } from "zod";

export const FindingStatusSchema = z.enum(["confirmed", "unclear", "missing"]);
export type FindingStatus = z.infer<typeof FindingStatusSchema>;

export const FindingCategorySchema = z.enum([
  "Objective",
  "Deliverable",
  "Out of Scope",
  "Users & Platform",
  "Timeline",
  "Budget",
  "Technical & Integrations",
  "Compliance & Security",
  "Acceptance Criteria",
  "Content & Assets",
]);
export type FindingCategory = z.infer<typeof FindingCategorySchema>;

export const EvidenceSourceSchema = z.enum(["original", "reply"]);
export type EvidenceSource = z.infer<typeof EvidenceSourceSchema>;

export const EvidenceQuoteSchema = z.object({
  id: z.string(),
  text: z.string().min(1),
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
  source: EvidenceSourceSchema.default("original"),
  isNonEnglish: z.boolean().optional(),
  englishGloss: z.string().optional(),
});
export type EvidenceQuote = z.infer<typeof EvidenceQuoteSchema>;

export const FindingSchema = z.object({
  id: z.string(),
  title: z.string().min(2).max(120),
  detail: z.string().min(2).max(600),
  category: FindingCategorySchema,
  status: FindingStatusSchema,
  evidence: z.array(EvidenceQuoteSchema),
  linkedQuestion: z.string().optional(),
  addedByUser: z.boolean().default(false),
  updatedFromReply: z.boolean().optional(),
  originalStatus: FindingStatusSchema.optional(),
  note: z.string().optional(),
});
export type Finding = z.infer<typeof FindingSchema>;

export const ClientQuestionSchema = z.object({
  id: z.string(),
  priority: z.number().int().min(1).max(20),
  question: z.string().min(5),
  whyItMatters: z.string(),
  category: FindingCategorySchema,
  relatedFindingId: z.string().optional(),
  statusOrigin: z.enum(["unclear", "missing", "conflict", "custom"]),
  addedByUser: z.boolean().default(false),
  resolved: z.boolean().default(false),
});
export type ClientQuestion = z.infer<typeof ClientQuestionSchema>;

export const ChecklistItemSchema = z.object({
  id: z.string(),
  text: z.string().min(2),
  category: z.string(),
  checked: z.boolean().default(false),
  addedByUser: z.boolean().default(false),
  findingId: z.string().optional(),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const BriefSectionSchema = z.object({
  id: z.string(),
  key: z.enum([
    "overview",
    "objectives",
    "deliverables",
    "outOfScope",
    "usersAndPlatforms",
    "timeline",
    "budget",
    "technical",
    "acceptance",
    "openItems",
  ]),
  title: z.string(),
  content: z.string(),
  isTbc: z.boolean(),
  confirmedCount: z.number().int().nonnegative(),
  excludedCount: z.number().int().nonnegative(),
  editedByUser: z.boolean().default(false),
});
export type BriefSection = z.infer<typeof BriefSectionSchema>;

export const ConflictResolutionSchema = z.enum([
  "unresolved",
  "keep_original",
  "accept_reply",
  "ask_client",
]);
export type ConflictResolution = z.infer<typeof ConflictResolutionSchema>;

export const ConflictItemSchema = z.object({
  id: z.string(),
  topic: z.string(),
  category: FindingCategorySchema,
  severity: z.enum(["high", "medium", "low"]),
  originalQuote: EvidenceQuoteSchema,
  replyQuote: EvidenceQuoteSchema,
  originalSummary: z.string(),
  replySummary: z.string(),
  explanation: z.string(),
  resolution: ConflictResolutionSchema.default("unresolved"),
  relatedFindingId: z.string().optional(),
});
export type ConflictItem = z.infer<typeof ConflictItemSchema>;

export const ReplyChangeSchema = z.object({
  id: z.string(),
  type: z.enum(["resolved", "updated", "added", "contradiction"]),
  category: FindingCategorySchema,
  title: z.string(),
  beforeText: z.string().optional(),
  afterText: z.string(),
  replyQuote: EvidenceQuoteSchema,
  relatedFindingId: z.string().optional(),
  applied: z.boolean().default(false),
});
export type ReplyChange = z.infer<typeof ReplyChangeSchema>;

export const AnalysisEngineModeSchema = z.enum(["smart", "rules_only"]);
export type AnalysisEngineMode = z.infer<typeof AnalysisEngineModeSchema>;

export const RequestInputSchema = z.object({
  projectName: z.string().max(120).optional(),
  clientText: z
    .string()
    .trim()
    .min(30, "Please paste at least 30 characters so BriefReady can extract verifiable evidence.")
    .max(15000, "Please keep the client message under 15,000 characters."),
  consentGiven: z.literal(true, {
    errorMap: () => ({
      message: "Please confirm the processing notice before running analysis.",
    }),
  }),
  engineMode: AnalysisEngineModeSchema.default("smart"),
});

export const ReplyInputSchema = z.object({
  replyText: z
    .string()
    .trim()
    .min(15, "Please paste at least 15 characters of the client reply.")
    .max(10000, "Please keep the client reply under 10,000 characters."),
  consentGiven: z.literal(true, {
    errorMap: () => ({
      message: "Please confirm the processing notice before checking this reply.",
    }),
  }),
});

export interface BriefAnalysisState {
  id: string;
  projectName: string;
  originalText: string;
  analyzedAt: string;
  engineMode: AnalysisEngineMode;
  rulesFallbackReason?: string;
  detectedLanguage: "en" | "hinglish";
  hinglishTerms: string[];
  findings: Finding[];
  questions: ClientQuestion[];
  briefSections: BriefSection[];
  checklist: ChecklistItem[];
  replyText?: string;
  replyCheckedAt?: string;
  conflicts: ConflictItem[];
  replyChanges: ReplyChange[];
  sensitiveWarnings: string[];
  sampleId?: string;
}

export interface SampleRequest {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  language: "en" | "hinglish";
  projectName: string;
  text: string;
  sampleReply: string;
}

export interface ToastMessage {
  id: string;
  kind: "success" | "info" | "error" | "warning";
  title: string;
  description?: string;
}
