import { describe, expect, it } from "vitest";
import { detectVagueTerms, isExplicitExclusion, isStatementVague } from "@/lib/rules";

describe("rules.ts — vague-term and exclusion detection", () => {
  it("flags English vague timeline, budget, and subjective quality phrases", () => {
    const msg =
      "We want a super fast, premium app launched as soon as possible. Budget is around $20k depending on scope, and we can finalize KPIs later.";
    const hits = detectVagueTerms(msg);
    const matched = hits.map((h) => h.matchedText.toLowerCase());
    expect(matched).toContain("super fast");
    expect(matched).toContain("premium");
    expect(matched).toContain("as soon as possible");
    expect(matched).toContain("around");
    expect(matched).toContain("depending on scope");
    expect(matched).toContain("later");
    expect(hits.every((h) => msg.slice(h.start, h.end) === h.matchedText)).toBe(true);
  });

  it("flags Hinglish tentative phrasing", () => {
    const msg = "Budget 1.5 lakh soch rahe hain, agle mahine tak best hai, baaki dekh lenge.";
    const hits = detectVagueTerms(msg);
    const matched = hits.map((h) => h.matchedText.toLowerCase());
    expect(matched).toContain("soch rahe");
    expect(matched).toContain("agle mahine");
    expect(matched).toContain("best hai");
    expect(matched).toContain("dekh lenge");
  });

  it("returns false for concrete unambiguous requirements", () => {
    expect(isStatementVague("Google Workspace SSO login is required by June 30, 2027.")).toBe(false);
  });

  it("detects explicit Phase 1 exclusions in English and Hinglish", () => {
    expect(isExplicitExclusion("We are not redesigning the billing portal in Phase 1.")).toBe(true);
    expect(isExplicitExclusion("Mobile app abhi nahi chahiye, website only.")).toBe(true);
    expect(isExplicitExclusion("Include Stripe billing at checkout.")).toBe(false);
  });
});
