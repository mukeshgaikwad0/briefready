import { describe, expect, it } from "vitest";
import { formatQuestionsForCopy, generatePrioritizedQuestions } from "@/lib/questions";
import type { ConflictItem, Finding } from "@/types/briefready";

describe("questions.ts — prioritized client questions", () => {
  const findings: Finding[] = [
    {
      id: "f-budget",
      title: "Budget cap",
      detail: "Missing budget.",
      category: "Budget",
      status: "missing",
      evidence: [],
      addedByUser: false,
    },
    {
      id: "f-assets",
      title: "Figma assets",
      detail: "Pending assets.",
      category: "Content & Assets",
      status: "unclear",
      evidence: [{ id: "q1", text: "next week", start: 0, end: 9, source: "original" }],
      addedByUser: false,
    },
    {
      id: "f-confirmed",
      title: "SSO",
      detail: "Already confirmed.",
      category: "Technical & Integrations",
      status: "confirmed",
      evidence: [{ id: "q2", text: "SSO", start: 10, end: 13, source: "original" }],
      addedByUser: false,
    },
  ];

  const conflict: ConflictItem = {
    id: "c1",
    topic: "Launch Deadline",
    category: "Timeline",
    severity: "high",
    originalQuote: { id: "o1", text: "6-8 weeks", start: 0, end: 9, source: "original" },
    replyQuote: { id: "r1", text: "3 weeks", start: 0, end: 7, source: "reply" },
    originalSummary: "6-8 weeks",
    replySummary: "3 weeks hard deadline",
    explanation: "Shortened drastically.",
    resolution: "unresolved",
  };

  it("ranks unresolved conflicts ahead of missing and unclear items, skipping confirmed", () => {
    const qs = generatePrioritizedQuestions(findings, [conflict]);
    expect(qs).toHaveLength(3);
    expect(qs[0].statusOrigin).toBe("conflict");
    expect(qs[1].category).toBe("Budget");
    expect(qs[2].category).toBe("Content & Assets");
  });

  it("preserves user edits and custom questions in formatted copy output", () => {
    const initial = generatePrioritizedQuestions(findings, []);
    const edited = initial.map((q) =>
      q.relatedFindingId === "f-budget"
        ? { ...q, question: "CUSTOM EDITED: What is the approved fixed budget?" }
        : q
    );
    edited.push({
      id: "custom-1",
      priority: 9,
      question: "Do you require WCAG 2.1 AA accessibility compliance?",
      whyItMatters: "Impacts QA scope.",
      category: "Compliance & Security",
      statusOrigin: "custom",
      addedByUser: true,
      resolved: false,
    });

    const refreshed = generatePrioritizedQuestions(findings, [], edited);
    const copied = formatQuestionsForCopy("Acme App", refreshed, 5);
    expect(copied).toContain("CUSTOM EDITED: What is the approved fixed budget?");
    expect(copied).toContain("Do you require WCAG 2.1 AA accessibility compliance?");
  });
});
