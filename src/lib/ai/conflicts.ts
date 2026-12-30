import { GoogleGenAI } from "@google/genai";
import { analyzeClientReply } from "@/lib/analyzer";
import { getServerEnv } from "@/lib/env";
import { GeminiIntegrationError } from "@/lib/ai/gemini";
import {
  BRIEFREADY_CONFLICT_SYSTEM_INSTRUCTION,
  buildConflictUserPrompt,
} from "@/lib/ai/prompts";
import {
  GeminiConflictOutput,
  GeminiConflictOutputSchema,
  ReplyAnalyzeRequest,
} from "@/lib/schema";
import { verifyQuoteInSource } from "@/lib/verify";
import type { BriefAnalysisState, ConflictItem, ReplyChange } from "@/types/briefready";

export interface ConflictDetectionResult {
  conflicts: ConflictItem[];
  changes: ReplyChange[];
  engineUsed: "gemini" | "rules_only";
  fallbackUsed: boolean;
  model?: string;
  rejectedQuotesCount: number;
  warnings: string[];
}

export interface ConflictClientOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  generateContentOverride?: (args: {
    model: string;
    systemInstruction: string;
    userPrompt: string;
    signal: AbortSignal;
  }) => Promise<string | undefined>;
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

export function parseAndValidateConflictPayload(
  rawText: string | undefined
): GeminiConflictOutput {
  if (!rawText || rawText.trim().length === 0) {
    throw new GeminiIntegrationError(
      "GEMINI_INVALID_OUTPUT",
      "Gemini conflict check returned an empty response.",
      502,
      true
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonFences(rawText));
  } catch {
    throw new GeminiIntegrationError(
      "GEMINI_INVALID_OUTPUT",
      "Gemini conflict check returned malformed JSON.",
      502,
      true
    );
  }

  const validated = GeminiConflictOutputSchema.safeParse(parsedJson);
  if (!validated.success) {
    const issues = validated.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    throw new GeminiIntegrationError(
      "GEMINI_INVALID_OUTPUT",
      `Gemini conflict JSON failed Zod validation (${issues}).`,
      502,
      true
    );
  }

  return validated.data;
}

/**
 * Verifies BOTH original and reply quotes deterministically against their exact source messages.
 * Any conflict whose reply or original quote cannot be verified verbatim is rejected
 * (never presented as an unsupported contradiction).
 */
export function validateConflictEvidence(
  originalText: string,
  replyText: string,
  output: GeminiConflictOutput
): {
  conflicts: ConflictItem[];
  changes: ReplyChange[];
  rejectedQuotesCount: number;
  warnings: string[];
} {
  let rejectedQuotesCount = 0;
  const warnings: string[] = [];
  const conflicts: ConflictItem[] = [];
  const changes: ReplyChange[] = [];

  for (const raw of output.conflicts) {
    const origQuote = verifyQuoteInSource(originalText, raw.originalQuoteText, "original");
    const replyQuote = verifyQuoteInSource(replyText, raw.replyQuoteText, "reply");
    if (!origQuote || !replyQuote) {
      rejectedQuotesCount++;
      warnings.push(
        `Rejected unverified conflict "${raw.topic}": ${
          !origQuote ? "original quote missing" : "reply quote missing"
        } from source text.`
      );
      continue;
    }

    conflicts.push({
      id: makeId("cnf"),
      topic: raw.topic,
      category: raw.category,
      severity: raw.severity,
      originalQuote: origQuote,
      replyQuote,
      originalSummary: raw.originalSummary,
      replySummary: raw.replySummary,
      explanation: raw.explanation,
      resolution: "unresolved",
      relatedFindingId: raw.relatedFindingId,
    });
  }

  for (const raw of output.changes) {
    const replyQuote = verifyQuoteInSource(replyText, raw.replyQuoteText, "reply");
    if (!replyQuote) {
      rejectedQuotesCount++;
      warnings.push(
        `Rejected unverified reply change "${raw.title}": reply quote not found verbatim.`
      );
      continue;
    }

    changes.push({
      id: makeId("chg"),
      type: raw.type,
      category: raw.category,
      title: raw.title,
      beforeText: raw.beforeText,
      afterText: raw.afterText,
      replyQuote,
      relatedFindingId: raw.relatedFindingId,
      applied: false,
    });
  }

  return { conflicts, changes, rejectedQuotesCount, warnings };
}

function runDeterministicReplyFallback(
  input: ReplyAnalyzeRequest,
  reason?: string
): ConflictDetectionResult {
  const pseudoState: BriefAnalysisState = {
    id: "stateless-reply-check",
    projectName: input.projectName || "Project",
    originalText: input.originalText,
    analyzedAt: new Date().toISOString(),
    engineMode: "rules_only",
    detectedLanguage: "en",
    hinglishTerms: [],
    findings: input.existingFindings.map((f) => ({
      ...f,
      evidence: [],
      addedByUser: false,
    })),
    questions: [],
    briefSections: [],
    checklist: [],
    conflicts: [],
    replyChanges: [],
    sensitiveWarnings: [],
  };

  const { conflicts, changes } = analyzeClientReply(pseudoState, input.replyText);
  return {
    conflicts,
    changes,
    engineUsed: "rules_only",
    fallbackUsed: Boolean(reason),
    rejectedQuotesCount: 0,
    warnings: reason ? [reason] : [],
  };
}

/**
 * Stateless server-side Client Reply Loop & Conflict Detection service.
 * Uses `@google/genai` when configured, validates both original & reply quotes
 * deterministically, and cleanly falls back to deterministic rules when unavailable.
 */
export async function detectReplyConflicts(
  input: ReplyAnalyzeRequest,
  options: ConflictClientOptions = {}
): Promise<ConflictDetectionResult> {
  if (input.engineMode === "rules_only") {
    return runDeterministicReplyFallback(input);
  }

  const env = getServerEnv();
  const apiKey = options.apiKey ?? env.geminiApiKey;
  const model = options.model ?? env.geminiModel;
  const timeoutMs = options.timeoutMs ?? env.geminiTimeoutMs;

  if (!options.generateContentOverride && !apiKey) {
    if (!input.allowFallback) {
      throw new GeminiIntegrationError(
        "GEMINI_NOT_CONFIGURED",
        "GEMINI_API_KEY is not configured on the server.",
        503,
        true
      );
    }
    return runDeterministicReplyFallback(
      input,
      "GEMINI_API_KEY is not configured. Returned deterministic conflict check."
    );
  }

  const userPrompt = buildConflictUserPrompt({
    originalText: input.originalText,
    replyText: input.replyText,
    existingFindings: input.existingFindings,
  });

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const callPromise = options.generateContentOverride
      ? options.generateContentOverride({
          model,
          systemInstruction: BRIEFREADY_CONFLICT_SYSTEM_INSTRUCTION,
          userPrompt,
          signal: controller.signal,
        })
      : (async () => {
          const ai = new GoogleGenAI({ apiKey: apiKey! });
          const res = await ai.models.generateContent({
            model,
            contents: userPrompt,
            config: {
              systemInstruction: BRIEFREADY_CONFLICT_SYSTEM_INSTRUCTION,
              temperature: 0.1,
              topP: 0.8,
              responseMimeType: "application/json",
              abortSignal: controller.signal,
            },
          });
          return res.text;
        })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        const err = new Error(`Timed out after ${timeoutMs}ms`);
        err.name = "AbortError";
        reject(err);
      }, timeoutMs);
    });

    const rawText = await Promise.race([callPromise, timeoutPromise]);
    const validated = parseAndValidateConflictPayload(rawText);
    const verified = validateConflictEvidence(
      input.originalText,
      input.replyText,
      validated
    );

    return {
      conflicts: verified.conflicts,
      changes: verified.changes,
      engineUsed: "gemini",
      fallbackUsed: false,
      model,
      rejectedQuotesCount: verified.rejectedQuotesCount,
      warnings: verified.warnings,
    };
  } catch (err) {
    if (!input.allowFallback) {
      if (err instanceof GeminiIntegrationError) throw err;
      throw new GeminiIntegrationError(
        err instanceof Error && err.name === "AbortError"
          ? "GEMINI_TIMEOUT"
          : "GEMINI_UPSTREAM_ERROR",
        err instanceof Error ? err.message : "Unable to check reply conflicts.",
        err instanceof Error && err.name === "AbortError" ? 504 : 502,
        true
      );
    }
    return runDeterministicReplyFallback(
      input,
      `Gemini conflict check unavailable: returned deterministic rules-only result.`
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
