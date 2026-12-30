import {
  analyzeClientRequest,
  detectHinglish,
  detectSensitiveData,
} from "@/lib/analyzer";
import { buildBriefChecklist, generateDeterministicBrief } from "@/lib/brief";
import { generatePrioritizedQuestions } from "@/lib/questions";
import {
  extractRequirementsWithGemini,
  GeminiIntegrationError,
} from "@/lib/ai/gemini";
import { mapExtractionToFindings } from "@/lib/ai/validator";
import { getServerEnv } from "@/lib/env";
import type { AnalyzeRequest, VerifiedStructuredExtraction } from "@/lib/schema";
import type { BriefAnalysisState } from "@/types/briefready";

export interface AnalyzeServiceResult {
  analysis: BriefAnalysisState;
  extraction?: VerifiedStructuredExtraction;
  engineUsed: "gemini" | "rules_only";
  fallbackUsed: boolean;
  model?: string;
  requiresManualReview: true;
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Orchestrates stateless server-side requirement extraction.
 * - Uses official @google/genai SDK when engineMode === "smart" and GEMINI_API_KEY is set.
 * - Runs deterministic quote-offset verification & anti-hallucination guardrails on every output.
 * - Falls back cleanly to deterministic rules-only extraction when configured or requested.
 * - Never stores client messages on the server and always flags manual review.
 */
export async function runAnalyzeService(
  input: AnalyzeRequest
): Promise<AnalyzeServiceResult> {
  const env = getServerEnv();
  const trimmed = input.clientText.trim();

  // Explicit rules-only mode
  if (input.engineMode === "rules_only") {
    const local = analyzeClientRequest({
      projectName: input.projectName,
      clientText: trimmed,
      engineMode: "rules_only",
      sampleId: input.sampleId,
    });
    return {
      analysis: local,
      engineUsed: "rules_only",
      fallbackUsed: false,
      requiresManualReview: true,
    };
  }

  // Smart mode with live Gemini key configured
  if (env.geminiApiKey) {
    try {
      const { verified, model } = await extractRequirementsWithGemini({
        clientText: trimmed,
        projectName: input.projectName,
      });

      const localHinglish = detectHinglish(trimmed);
      const sensitiveWarnings = detectSensitiveData(trimmed);
      const findings = mapExtractionToFindings(verified);

      const projectName =
        input.projectName?.trim() || verified.projectName?.trim() || "Client Scope Brief";

      const detectedLanguage =
        verified.detectedLanguage === "hinglish" || localHinglish.detected
          ? "hinglish"
          : "en";

      const hinglishTerms =
        verified.hinglishTerms.length > 0 ? verified.hinglishTerms : localHinglish.terms;

      const questions = generatePrioritizedQuestions(findings, []);
      const briefSections = generateDeterministicBrief(projectName, findings);
      const checklist = buildBriefChecklist(findings);

      const analysis: BriefAnalysisState = {
        id: makeId("an"),
        projectName,
        originalText: trimmed,
        analyzedAt: new Date().toISOString(),
        engineMode: "smart",
        detectedLanguage,
        hinglishTerms,
        findings,
        questions,
        briefSections,
        checklist,
        conflicts: [],
        replyChanges: [],
        sensitiveWarnings,
        sampleId: input.sampleId,
      };

      return {
        analysis,
        extraction: verified,
        engineUsed: "gemini",
        fallbackUsed: false,
        model,
        requiresManualReview: true,
      };
    } catch (err) {
      if (!input.allowFallback) {
        throw err;
      }

      const reason =
        err instanceof GeminiIntegrationError
          ? `Gemini unavailable (${err.code}): fell back to deterministic server-side rules-only extraction.`
          : "Gemini analysis failed: fell back to deterministic server-side rules-only extraction.";

      const fallback = analyzeClientRequest({
        projectName: input.projectName,
        clientText: trimmed,
        engineMode: "rules_only",
        sampleId: input.sampleId,
      });

      return {
        analysis: {
          ...fallback,
          rulesFallbackReason: reason,
        },
        engineUsed: "rules_only",
        fallbackUsed: true,
        requiresManualReview: true,
      };
    }
  }

  // GEMINI_API_KEY not configured
  if (!input.allowFallback) {
    throw new GeminiIntegrationError(
      "GEMINI_NOT_CONFIGURED",
      "GEMINI_API_KEY is not configured on the server. Set it in .env.local or enable fallback.",
      503,
      true
    );
  }

  const fallback = analyzeClientRequest({
    projectName: input.projectName,
    clientText: trimmed,
    engineMode: "rules_only",
    sampleId: input.sampleId,
  });

  return {
    analysis: {
      ...fallback,
      rulesFallbackReason:
        "GEMINI_API_KEY is not configured on the server. Returned deterministic rules-only extraction.",
    },
    engineUsed: "rules_only",
    fallbackUsed: true,
    requiresManualReview: true,
  };
}
