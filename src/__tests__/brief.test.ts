import { describe, expect, it } from "vitest";
import {
  buildProjectBriefMarkdown,
  generateDeterministicBrief,
} from "@/lib/brief";
import type { BriefAnalysisState, Finding } from "@/types/briefready";

const sampleFindings: Finding[] = [
  {
    id: "f1",
    title: "Guided Onboarding Wizard",
    detail: "4-step onboarding wizard with role checklists.",
    category: "Deliverable",
    status: "confirmed",
    evidence: [{ id: "q1", text: "4-step onboarding wizard", start: 0, end: 24, source: "original" }],
    addedByUser: false,
  },
  {
    id: "f2",
    title: "Tentative Budget",
    detail: "Roughly $25k–$35k depending on scope.",
    category: "Budget",
    status: "unclear",
    evidence: [{ id: "q2", text: "around $25k–$35k", start: 30, end: 46, source: "original" }],
    addedByUser: false,
  },
  {
    id: "f3",
    title: "Missing Security Standard",
    detail: "No compliance standard specified.",
    category: "Compliance & Security",
    status: "missing",
    evidence: [],
    addedByUser: false,
  },
  {
    id: "f4",
    title: "Google SSO Confirmed",
    detail: "Google Workspace SSO verified by lead.",
    category: "Technical & Integrations",
    status: "confirmed",
    evidence: [{ id: "q4", text: "Google Workspace SSO", start: 50, end: 70, source: "original" }],
    addedByUser: true,
  },
];

describe("brief.ts — Confirmed-only deterministic brief & export", () => {
  it("populates committed sections strictly from Confirmed findings with evidence", () => {
    const sections = generateDeterministicBrief("Northstar", sampleFindings);
    const deliverables = sections.find((s) => s.key === "deliverables")!;
    const budget = sections.find((s) => s.key === "budget")!;
    const technical = sections.find((s) => s.key === "technical")!;

    expect(deliverables.isTbc).toBe(false);
    expect(deliverables.content).toContain("Guided Onboarding Wizard");
    expect(budget.isTbc).toBe(true);
    expect(budget.content).toBe("To be confirmed");
    expect(technical.content).toContain("[Added by you]");
  });

  it("preserves user-edited sections when regenerating", () => {
    const initial = generateDeterministicBrief("Northstar", sampleFindings);
    const edited = initial.map((s) =>
      s.key === "overview"
        ? { ...s, content: "Custom user summary.", editedByUser: true, isTbc: false }
        : s
    );
    const rebuilt = generateDeterministicBrief("Northstar", sampleFindings, edited);
    expect(rebuilt.find((s) => s.key === "overview")?.content).toBe("Custom user summary.");
    expect(rebuilt.find((s) => s.key === "overview")?.editedByUser).toBe(true);
  });

  it("exports Markdown containing edits, tags, TBC markers, and Evidence Appendix", () => {
    const sections = generateDeterministicBrief("Northstar", sampleFindings).map((s) =>
      s.key === "overview"
        ? { ...s, content: "Custom user summary.", editedByUser: true, isTbc: false }
        : s
    );
    const state: BriefAnalysisState = {
      id: "an-1",
      projectName: "Northstar Onboarding",
      originalText: "sample",
      analyzedAt: new Date("2026-12-30T00:00:00Z").toISOString(),
      engineMode: "smart",
      detectedLanguage: "en",
      hinglishTerms: [],
      findings: sampleFindings,
      questions: [],
      briefSections: sections,
      checklist: [{ id: "c1", text: "Check SSO", category: "Auth", checked: true, addedByUser: true }],
      conflicts: [],
      replyChanges: [],
      sensitiveWarnings: [],
    };
    const md = buildProjectBriefMarkdown(state);
    expect(md).toContain("Custom user summary.");
    expect(md).toContain("Edited by you");
    expect(md).toContain("Added by you");
    expect(md).toContain("To be confirmed");
    expect(md).toContain("Evidence Appendix (Verified Source Quotes)");
    expect(md).toContain("_(chars 0–24)_");
  });
});
