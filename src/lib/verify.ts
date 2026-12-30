import type { EvidenceQuote, Finding, FindingStatus } from "@/types/briefready";

export interface VerifiedSpanResult {
  text: string;
  start: number;
  end: number;
  matchType: "exact" | "case_insensitive" | "whitespace_normalized";
}

function makeQuoteId(): string {
  return `qt-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Normalizes whitespace while maintaining an exact index map back to the
 * original source text so returned offsets ALWAYS slice verbatim original text.
 */
function findWhitespaceNormalizedSpan(
  sourceText: string,
  snippet: string
): { start: number; end: number; text: string } | null {
  const indexMap: number[] = [];
  let normSource = "";
  let prevWasSpace = false;

  for (let i = 0; i < sourceText.length; i++) {
    const ch = sourceText[i];
    if (/\s/.test(ch)) {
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
  if (normSnippet.length < 2) return null;

  const matchIdx = normSource.indexOf(normSnippet);
  if (matchIdx === -1) return null;

  const startOriginal = indexMap[matchIdx];
  const lastCharOriginal = indexMap[matchIdx + normSnippet.length - 1];
  if (startOriginal === undefined || lastCharOriginal === undefined) return null;

  const endOriginal = lastCharOriginal + 1;
  return {
    start: startOriginal,
    end: endOriginal,
    text: sourceText.slice(startOriginal, endOriginal),
  };
}

/**
 * Deterministically verifies that `snippet` exists inside `sourceText` and
 * returns the exact verbatim substring with calculated `[start, end)` offsets.
 * Never trusts AI-supplied character positions.
 */
export function verifyQuoteSpan(
  sourceText: string,
  snippet: string
): VerifiedSpanResult | null {
  const candidate = snippet.trim();
  if (!sourceText || candidate.length < 2) return null;

  // 1. Exact character-for-character match
  const exactIdx = sourceText.indexOf(candidate);
  if (exactIdx !== -1) {
    return {
      text: sourceText.slice(exactIdx, exactIdx + candidate.length),
      start: exactIdx,
      end: exactIdx + candidate.length,
      matchType: "exact",
    };
  }

  // 2. Case-insensitive match (still slices exact original casing)
  const ciIdx = sourceText.toLowerCase().indexOf(candidate.toLowerCase());
  if (ciIdx !== -1) {
    return {
      text: sourceText.slice(ciIdx, ciIdx + candidate.length),
      start: ciIdx,
      end: ciIdx + candidate.length,
      matchType: "case_insensitive",
    };
  }

  // 3. Whitespace-normalized match (handles line wraps & double spaces)
  const norm = findWhitespaceNormalizedSpan(sourceText, candidate);
  if (norm) {
    return {
      text: norm.text,
      start: norm.start,
      end: norm.end,
      matchType: "whitespace_normalized",
    };
  }

  return null;
}

/**
 * Builds a verified `EvidenceQuote` tied strictly to `sourceText`.
 * Returns `null` if the snippet cannot be verified verbatim.
 */
export function verifyQuoteInSource(
  sourceText: string,
  snippet: string,
  source: "original" | "reply" = "original",
  opts?: { isNonEnglish?: boolean; englishGloss?: string }
): EvidenceQuote | null {
  const span = verifyQuoteSpan(sourceText, snippet);
  if (!span) return null;
  return {
    id: makeQuoteId(),
    text: span.text,
    start: span.start,
    end: span.end,
    source,
    isNonEnglish: opts?.isNonEnglish,
    englishGloss: opts?.englishGloss,
  };
}

/**
 * Re-verifies every quote attached to a Finding against the authoritative source text
 * and ensures its status respects the evidence guardrail (no Confirmed/Unclear without quote).
 */
export function verifyFindingEvidence(
  finding: Finding,
  originalText: string,
  replyText?: string
): { finding: Finding; verifiedCount: number; rejectedCount: number; statusAdjusted: boolean } {
  const verified: EvidenceQuote[] = [];
  const seen = new Set<string>();
  let rejectedCount = 0;

  for (const q of finding.evidence) {
    const sourceText = q.source === "reply" && replyText ? replyText : originalText;
    const span = verifyQuoteSpan(sourceText, q.text);
    if (!span) {
      rejectedCount++;
      continue;
    }
    const key = `${q.source}:${span.start}:${span.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    verified.push({
      id: q.id || makeQuoteId(),
      text: span.text,
      start: span.start,
      end: span.end,
      source: q.source,
      isNonEnglish: q.isNonEnglish,
      englishGloss: q.englishGloss,
    });
  }

  const safeStatus = enforceEvidenceStatus(finding.status, verified.length);
  const statusAdjusted = safeStatus !== finding.status;

  return {
    finding: {
      ...finding,
      status: safeStatus,
      evidence: verified,
    },
    verifiedCount: verified.length,
    rejectedCount,
    statusAdjusted,
  };
}

/**
 * Deterministic status guardrail:
 * - Neither Confirmed nor Unclear may exist without at least one verified verbatim quote.
 */
export function enforceEvidenceStatus(
  requestedStatus: FindingStatus,
  verifiedQuoteCount: number
): FindingStatus {
  if (verifiedQuoteCount === 0 && requestedStatus !== "missing") {
    return "missing";
  }
  return requestedStatus;
}

/**
 * Confirms an already-indexed quote still matches the exact slice inside `sourceText`.
 */
export function isQuoteOffsetExact(sourceText: string, quote: EvidenceQuote): boolean {
  if (quote.start < 0 || quote.end <= quote.start || quote.end > sourceText.length) {
    return false;
  }
  return sourceText.slice(quote.start, quote.end) === quote.text;
}
