import type { Finding, FindingCategory, FindingStatus } from "@/types/briefready";
import {
  EXTRACTION_DOMAIN_LABELS,
  ExtractionDomain,
  GeminiRawItem,
  GeminiStructuredExtraction,
  VerifiedExtractionItem,
  VerifiedQuote,
  VerifiedStructuredExtraction,
} from "../schema";
import { detectPromptInjectionSignals } from "./prompts";

const MANUAL_REVIEW_NOTICE =
  "A matching verbatim quote is necessary but does not automatically prove correct interpretation. Please review extracted findings manually before issuing quotes or briefs.";

const ALL_DOMAINS: ExtractionDomain[] = [
  "deliverables",
  "features",
  "constraints",
  "deadlines",
  "responsibilities",
  "design_requirements",
  "acceptance_criteria",
];

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Maps each of the 7 AI extraction domains to a default existing BriefReady FindingCategory
 * so extracted items flow seamlessly into the existing frontend without redesigning any UI.
 */
export function defaultCategoryForDomain(domain: ExtractionDomain): FindingCategory {
  switch (domain) {
    case "deliverables":
      return "Deliverable";
    case "features":
      return "Deliverable";
    case "constraints":
      return "Out of Scope";
    case "deadlines":
      return "Timeline";
    case "responsibilities":
      return "Content & Assets";
    case "design_requirements":
      return "Users & Platform";
    case "acceptance_criteria":
      return "Acceptance Criteria";
  }
}

/**
 * Normalizes whitespace while building a character-index map back to the exact original string.
 * Allows matching when an LLM collapses double spaces or line breaks, while ALWAYS returning
 * the exact verbatim slice and deterministic character offsets from the original message.
 */
function findWhitespaceNormalizedMatch(
  sourceText: string,
  snippet: string
): { start: number; end: number; text: string } | null {
  const indexMap: number[] = [];
  let normSource = "";
  let prevWasSpace = false;

  for (let i = 0; i < sourceText.length; i++) {
    const ch = sourceText[i];
    const isSpace = /\s/.test(ch);
    if (isSpace) {
      if (!prevWasSpace && normSource.length > 0) {
        normSource += " ";
        indexMap.push(i);
      }
      prevWasSpace = true;
    } else {
      normSource += ch.toLowerCase();
      indexMap.push(i);
      prevWasSpace = false;
    }
  }

  const normSnippet = snippet.trim().replace(/\s+/g, " ").toLowerCase();
  if (!normSnippet) return null;

  const matchIdx = normSource.indexOf(normSnippet);
  if (matchIdx === -1) return null;

  const startOriginal = indexMap[matchIdx];
  const endNormIdx = matchIdx + normSnippet.length - 1;
  const lastCharOriginal = indexMap[endNormIdx];
  if (startOriginal === undefined || lastCharOriginal === undefined) return null;

  const endOriginal = lastCharOriginal + 1;
  return {
    start: startOriginal,
    end: endOriginal,
    text: sourceText.slice(startOriginal, endOriginal),
  };
}

/**
 * Deterministically locates a quote inside `sourceText` and computes exact `[start, end)` offsets.
 * Never accepts AI-generated offsets. Rejects fabricated/unmatched quotes by returning `null`.
 */
export function locateVerbatimQuote(
  sourceText: string,
  rawQuote: { text: string; isNonEnglish?: boolean; englishGloss?: string }
): VerifiedQuote | null {
  const candidate = rawQuote.text.trim();
  if (candidate.length < 2) return null;

  // 1. Exact character-for-character match (preferred)
  const exactIdx = sourceText.indexOf(candidate);
  if (exactIdx !== -1) {
    return {
      id: makeId("qt"),
      text: sourceText.slice(exactIdx, exactIdx + candidate.length),
      start: exactIdx,
      end: exactIdx + candidate.length,
      matchType: "exact",
      source: "original",
      isNonEnglish: rawQuote.isNonEnglish,
      englishGloss: rawQuote.englishGloss,
    };
  }

  // 2. Case-insensitive exact-length match (still slices exact original text!)
  const ciIdx = sourceText.toLowerCase().indexOf(candidate.toLowerCase());
  if (ciIdx !== -1) {
    return {
      id: makeId("qt"),
      text: sourceText.slice(ciIdx, ciIdx + candidate.length),
      start: ciIdx,
      end: ciIdx + candidate.length,
      matchType: "case_insensitive",
      source: "original",
      isNonEnglish: rawQuote.isNonEnglish,
      englishGloss: rawQuote.englishGloss,
    };
  }

  // 3. Whitespace-normalized fallback (handles line-wrap / double-space differences)
  const norm = findWhitespaceNormalizedMatch(sourceText, candidate);
  if (norm && norm.text.length >= 2) {
    return {
      id: makeId("qt"),
      text: norm.text,
      start: norm.start,
      end: norm.end,
      matchType: "whitespace_normalized",
      source: "original",
      isNonEnglish: rawQuote.isNonEnglish,
      englishGloss: rawQuote.englishGloss,
    };
  }

  // Reject fabricated or paraphrased quote
  return null;
}

/**
 * Full deterministic validation pipeline for Gemini's structured 7-domain extraction.
 * - Verifies every quote exists verbatim in `sourceText` and computes exact offsets.
 * - Rejects duplicate or fabricated quotes.
 * - Enforces:
 *   - "confirmed" WITHOUT verified quote → downgraded to "unclear" (never presented as confirmed!)
 *   - "unclear" WITHOUT verified quote → downgraded to "missing" (cannot claim unclear evidence!)
 *   - "missing" with accidental quotes → quotes stripped so missing strictly means "not mentioned".
 * - Flags `requiresManualReview: true` on every verified item.
 */
export function validateExtractionEvidence(
  sourceText: string,
  extraction: GeminiStructuredExtraction
): VerifiedStructuredExtraction {
  let totalItemsEvaluated = 0;
  let verifiedQuotesCount = 0;
  let rejectedQuotesCount = 0;
  let downgradedConfirmed = 0;
  let downgradedUnclearToMissing = 0;
  const warnings: string[] = [];

  const promptInjectionSignals = detectPromptInjectionSignals(sourceText);
  if (promptInjectionSignals.length > 0) {
    warnings.push(
      `Untrusted input contained potential prompt-injection phrase(s): ${promptInjectionSignals.join(
        "; "
      )}. Treated strictly as raw data.`
    );
  }

  const domains: Record<ExtractionDomain, VerifiedExtractionItem[]> = {
    deliverables: [],
    features: [],
    constraints: [],
    deadlines: [],
    responsibilities: [],
    design_requirements: [],
    acceptance_criteria: [],
  };

  for (const domain of ALL_DOMAINS) {
    const rawItems: GeminiRawItem[] = extraction[domain];
    for (const raw of rawItems) {
      totalItemsEvaluated++;

      const verifiedEvidence: VerifiedQuote[] = [];
      const seenSpanKeys = new Set<string>();

      for (const rq of raw.quotes) {
        const located = locateVerbatimQuote(sourceText, rq);
        if (!located) {
          rejectedQuotesCount++;
          warnings.push(
            `Rejected unverified quote in "${domain}" → "${raw.title}" (not found verbatim in source).`
          );
          continue;
        }
        const spanKey = `${located.start}:${located.end}`;
        if (seenSpanKeys.has(spanKey)) continue;
        seenSpanKeys.add(spanKey);
        verifiedEvidence.push(located);
        verifiedQuotesCount++;
      }

      let safeStatus: FindingStatus = raw.status;
      let statusDowngraded = false;
      let downgradeReason: string | undefined;
      let finalEvidence = verifiedEvidence;

      if (raw.status === "confirmed" && verifiedEvidence.length === 0) {
        safeStatus = "missing";
        statusDowngraded = true;
        downgradedConfirmed++;
        downgradeReason =
          "Downgraded from Confirmed to Missing: no verbatim source quote verified in original message.";
        warnings.push(`${downgradeReason} Item: "${raw.title}".`);
      } else if (raw.status === "unclear" && verifiedEvidence.length === 0) {
        safeStatus = "missing";
        statusDowngraded = true;
        downgradedUnclearToMissing++;
        downgradeReason =
          "Downgraded from Unclear to Missing: no verbatim source quote verified in original message.";
        warnings.push(`${downgradeReason} Item: "${raw.title}".`);
      } else if (raw.status === "missing" && verifiedEvidence.length > 0) {
        // Missing strictly means unmentioned; if model attached a real quote, classify as unclear for review
        safeStatus = "unclear";
        statusDowngraded = true;
        downgradeReason =
          "Reclassified from Missing to Unclear because a matching source quote was found — please verify manually.";
        finalEvidence = verifiedEvidence;
      }

      const category: FindingCategory = raw.category ?? defaultCategoryForDomain(domain);
      const linkedQuestion =
        safeStatus === "confirmed"
          ? undefined
          : raw.linkedQuestion?.trim() ||
            `Please clarify or confirm the ${EXTRACTION_DOMAIN_LABELS[
              domain
            ].toLowerCase()} requirement: "${raw.title}".`;

      domains[domain].push({
        id: makeId("ext"),
        domain,
        title: raw.title.trim(),
        detail: raw.detail.trim(),
        category,
        status: safeStatus,
        originalAiStatus: raw.status,
        statusDowngraded,
        downgradeReason,
        evidence: finalEvidence,
        linkedQuestion,
        requiresManualReview: true,
      });
    }
  }

  return {
    projectName: extraction.projectName,
    detectedLanguage: extraction.detectedLanguage,
    hinglishTerms: extraction.hinglishTerms,
    domains,
    validationReport: {
      totalItemsEvaluated,
      verifiedQuotesCount,
      rejectedQuotesCount,
      downgradedConfirmed,
      downgradedUnclearToMissing,
      promptInjectionSignals,
      manualReviewNotice: MANUAL_REVIEW_NOTICE,
      warnings,
    },
  };
}

/**
 * Converts a verified 7-domain extraction into the flat `Finding[]` structure
 * consumed by the existing BriefReady frontend (zero UI changes required).
 */
export function mapExtractionToFindings(
  verified: VerifiedStructuredExtraction
): Finding[] {
  const findings: Finding[] = [];
  for (const domain of ALL_DOMAINS) {
    for (const item of verified.domains[domain]) {
      findings.push({
        id: item.id,
        title: item.title,
        detail: item.detail,
        category: item.category,
        status: item.status,
        evidence: item.evidence.map((q) => ({
          id: q.id,
          text: q.text,
          start: q.start,
          end: q.end,
          source: "original",
          isNonEnglish: q.isNonEnglish,
          englishGloss: q.englishGloss,
        })),
        linkedQuestion: item.linkedQuestion,
        addedByUser: false,
        note: item.downgradeReason
          ? `[${EXTRACTION_DOMAIN_LABELS[domain]}] ${item.downgradeReason}`
          : `Domain: ${EXTRACTION_DOMAIN_LABELS[domain]} · Manual review recommended.`,
      });
    }
  }
  return findings;
}
