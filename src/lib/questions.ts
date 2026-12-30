import type {
  ClientQuestion,
  ConflictItem,
  Finding,
  FindingCategory,
} from "@/types/briefready";

const CATEGORY_RISK_WEIGHT: Record<FindingCategory, number> = {
  Budget: 30,
  Timeline: 28,
  "Out of Scope": 24,
  "Users & Platform": 22,
  "Compliance & Security": 20,
  "Technical & Integrations": 18,
  Deliverable: 16,
  "Acceptance Criteria": 15,
  "Content & Assets": 12,
  Objective: 10,
};

function makeQuestionId(): string {
  return `q-${Math.random().toString(36).slice(2, 9)}`;
}

function defaultQuestionText(finding: Finding): string {
  if (finding.linkedQuestion && finding.linkedQuestion.trim().length > 5) {
    return finding.linkedQuestion.trim();
  }
  switch (finding.category) {
    case "Budget":
      return `Can you confirm the approved budget ceiling or range for Phase 1 ("${finding.title}")?`;
    case "Timeline":
      return `What is the target hard launch date or key milestone deadline for "${finding.title}"?`;
    case "Out of Scope":
      return `Which features or platforms should be explicitly excluded from Phase 1?`;
    case "Users & Platform":
      return `Which platforms (web, iOS, Android), browsers, and user roles must be supported at launch?`;
    case "Compliance & Security":
      return `Are specific security, compliance, or data residency standards (e.g., SOC 2, encryption, region) mandatory?`;
    case "Technical & Integrations":
      return `Which exact third-party integrations and API credentials/docs are required for Phase 1?`;
    case "Content & Assets":
      return `Who owns final delivery of brand assets, copy, and media — and when will they be ready?`;
    case "Acceptance Criteria":
      return `What measurable KPIs or sign-off criteria define a successful Phase 1 launch?`;
    default:
      return `Could you clarify the exact scope and expectation for "${finding.title}"?`;
  }
}

/**
 * Generates prioritized client questions directly from actual Missing, Unclear,
 * and unresolved Conflict items. Returns ranked list with highest delivery risk first.
 */
export function generatePrioritizedQuestions(
  findings: Finding[],
  conflicts: ConflictItem[] = [],
  existingQuestions: ClientQuestion[] = []
): ClientQuestion[] {
  // Preserve custom user-added questions across recalculations
  const customQuestions = existingQuestions.filter((q) => q.addedByUser);

  const candidates: Array<{
    question: string;
    whyItMatters: string;
    category: FindingCategory;
    relatedFindingId?: string;
    statusOrigin: "conflict" | "missing" | "unclear";
    score: number;
  }> = [];

  for (const c of conflicts) {
    if (c.resolution !== "unresolved" && c.resolution !== "ask_client") continue;
    candidates.push({
      question: `Regarding "${c.topic}": the original message said "${c.originalSummary}", while your reply noted "${c.replySummary}". Which version should govern Phase 1?`,
      whyItMatters:
        "Unresolved contradiction directly impacts scope commitment, pricing, or launch risk.",
      category: c.category,
      relatedFindingId: c.relatedFindingId,
      statusOrigin: "conflict",
      score: 100 + (CATEGORY_RISK_WEIGHT[c.category] ?? 10),
    });
  }

  for (const f of findings) {
    if (f.status === "confirmed") continue;
    candidates.push({
      question: defaultQuestionText(f),
      whyItMatters:
        f.status === "missing"
          ? `Missing ${f.category} detail — currently excluded and marked "To be confirmed" in the brief.`
          : `Ambiguous ${f.category} requirement — must be clarified before issuing a fixed quote.`,
      category: f.category,
      relatedFindingId: f.id,
      statusOrigin: f.status,
      score:
        (f.status === "missing" ? 60 : 50) +
        (CATEGORY_RISK_WEIGHT[f.category] ?? 10),
    });
  }

  candidates.sort((a, b) => b.score - a.score);

  const seen = new Set<string>();
  const deduped = candidates.filter((item) => {
    const fingerprint = item.question.toLowerCase().slice(0, 56);
    if (seen.has(fingerprint)) return false;
    seen.add(fingerprint);
    return true;
  });

  // Preserve user edits if a matching generated question was already edited
  const existingByFinding = new Map<string, ClientQuestion>();
  existingQuestions
    .filter((q) => !q.addedByUser && q.relatedFindingId)
    .forEach((q) => {
      existingByFinding.set(q.relatedFindingId!, q);
    });

  const ranked: ClientQuestion[] = deduped.map((item, idx) => {
    const prev = item.relatedFindingId
      ? existingByFinding.get(item.relatedFindingId)
      : undefined;
    return {
      id: prev?.id ?? makeQuestionId(),
      priority: idx + 1,
      question: prev ? prev.question : item.question,
      whyItMatters: prev ? prev.whyItMatters : item.whyItMatters,
      category: item.category,
      relatedFindingId: item.relatedFindingId,
      statusOrigin: item.statusOrigin,
      addedByUser: false,
      resolved: prev?.resolved ?? false,
    };
  });

  return [
    ...ranked,
    ...customQuestions.map((q, idx) => ({
      ...q,
      priority: ranked.length + idx + 1,
    })),
  ];
}

/**
 * Formats the top N (default 5) prioritized questions for copying to email, Slack, or WhatsApp.
 */
export function formatQuestionsForCopy(
  projectName: string,
  questions: ClientQuestion[],
  limit = 5
): string {
  const selected = questions.slice(0, limit);
  return [
    `Hi! Thanks for sharing the details for ${projectName}.`,
    `To finalize our scope and confirm timeline/estimate, could you clarify these ${selected.length} quick questions?`,
    ``,
    ...selected.map((q, idx) => `${idx + 1}. ${q.question}`),
    ``,
    `Once confirmed, we'll lock in the project brief and kickoff plan.`,
  ].join("\n");
}
