import { describe, expect, it } from "vitest";
import {
  enforceEvidenceStatus,
  isQuoteOffsetExact,
  verifyFindingEvidence,
  verifyQuoteInSource,
  verifyQuoteSpan,
} from "@/lib/verify";
import type { Finding } from "@/types/briefready";

describe("verify.ts — deterministic quote verification", () => {
  const source =
    "We need a 4-step guided onboarding wizard and Google Workspace SSO.\n  Budget is around $25k depending on scope.";

  it("locates exact verbatim substrings with accurate [start, end) offsets", () => {
    const span = verifyQuoteSpan(source, "Google Workspace SSO");
    expect(span).not.toBeNull();
    expect(span?.matchType).toBe("exact");
    expect(source.slice(span!.start, span!.end)).toBe("Google Workspace SSO");
  });

  it("handles case-insensitive matching while preserving original casing", () => {
    const span = verifyQuoteSpan(source, "google workspace sso");
    expect(span).not.toBeNull();
    expect(span?.matchType).toBe("case_insensitive");
    expect(span?.text).toBe("Google Workspace SSO");
  });

  it("handles whitespace/newline differences while slicing exact original text", () => {
    const span = verifyQuoteSpan(source, "SSO. Budget is around $25k");
    expect(span).not.toBeNull();
    expect(span?.matchType).toBe("whitespace_normalized");
    expect(source.slice(span!.start, span!.end)).toBe(span?.text);
  });

  it("rejects fabricated or paraphrased quotes", () => {
    expect(verifyQuoteSpan(source, "blockchain ledger integration")).toBeNull();
    expect(verifyQuoteInSource(source, "a non-existent quote")).toBeNull();
  });

  it("enforces status guardrails when zero verified quotes exist", () => {
    expect(enforceEvidenceStatus("confirmed", 0)).toBe("missing");
    expect(enforceEvidenceStatus("unclear", 0)).toBe("missing");
    expect(enforceEvidenceStatus("confirmed", 1)).toBe("confirmed");
  });

  it("strips unverified quotes and downgrades unsupported Confirmed finding", () => {
    const finding: Finding = {
      id: "f1",
      title: "Invented scope",
      detail: "Model fabricated a quote.",
      category: "Deliverable",
      status: "confirmed",
      evidence: [{ id: "q1", text: "does not exist", start: 0, end: 14, source: "original" }],
      addedByUser: false,
    };
    const res = verifyFindingEvidence(finding, source);
    expect(res.rejectedCount).toBe(1);
    expect(res.statusAdjusted).toBe(true);
    expect(res.finding.status).toBe("missing");
    expect(res.finding.evidence).toHaveLength(0);
  });

  it("validates exact offset integrity with isQuoteOffsetExact", () => {
    const q = verifyQuoteInSource(source, "4-step guided onboarding wizard");
    expect(q).not.toBeNull();
    expect(isQuoteOffsetExact(source, q!)).toBe(true);
    expect(isQuoteOffsetExact(source, { ...q!, start: q!.start + 1 })).toBe(false);
  });
});
