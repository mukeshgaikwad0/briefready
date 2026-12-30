import type {
  BriefAnalysisState,
  BriefSection,
  ChecklistItem,
  Finding,
  FindingCategory,
} from "@/types/briefready";

const BRIEF_SECTION_BLUEPRINT: Array<{
  key: BriefSection["key"];
  title: string;
  categories: FindingCategory[];
  openOnly?: boolean;
}> = [
  { key: "overview", title: "Project Overview", categories: ["Objective"] },
  { key: "objectives", title: "Confirmed Objectives", categories: ["Objective"] },
  { key: "deliverables", title: "In-Scope Deliverables", categories: ["Deliverable"] },
  { key: "outOfScope", title: "Out of Scope / Exclusions", categories: ["Out of Scope"] },
  {
    key: "usersAndPlatforms",
    title: "Target Users & Platforms",
    categories: ["Users & Platform"],
  },
  { key: "timeline", title: "Timeline & Milestones", categories: ["Timeline"] },
  { key: "budget", title: "Budget & Commercials", categories: ["Budget"] },
  {
    key: "technical",
    title: "Technical, Integrations & Compliance",
    categories: ["Technical & Integrations", "Compliance & Security"],
  },
  {
    key: "acceptance",
    title: "Acceptance Criteria & Assets",
    categories: ["Acceptance Criteria", "Content & Assets"],
  },
  {
    key: "openItems",
    title: "Open Items Pending Client Confirmation",
    categories: [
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
    ],
    openOnly: true,
  },
];

function makeSectionId(key: string): string {
  return `sec-${key}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Deterministically builds a structured Project Brief from VERIFIED Confirmed findings only.
 * - Unresolved / unconfirmed sections are strictly marked "To be confirmed".
 * - Preserves any section explicitly edited by the user (`editedByUser: true`).
 * - Preserves `[Added by you]` markers for manually added findings.
 */
export function generateDeterministicBrief(
  projectName: string,
  findings: Finding[],
  existingSections?: BriefSection[]
): BriefSection[] {
  const preservedEdits = new Map<BriefSection["key"], BriefSection>();
  existingSections?.forEach((sec) => {
    if (sec.editedByUser) {
      preservedEdits.set(sec.key, sec);
    }
  });

  return BRIEF_SECTION_BLUEPRINT.map((meta) => {
    const edited = preservedEdits.get(meta.key);
    if (edited) return edited;

    if (meta.openOnly) {
      const unresolved = findings.filter((f) => f.status !== "confirmed");
      if (unresolved.length === 0) {
        return {
          id: makeSectionId(meta.key),
          key: meta.key,
          title: meta.title,
          content: "All captured items are currently confirmed.",
          isTbc: false,
          confirmedCount: 0,
          excludedCount: 0,
          editedByUser: false,
        };
      }

      return {
        id: makeSectionId(meta.key),
        key: meta.key,
        title: meta.title,
        content: unresolved
          .map(
            (f) =>
              `• [${f.status === "missing" ? "MISSING" : "UNCLEAR"}] ${f.title} (${
                f.category
              })${f.addedByUser ? " [Added by you]" : ""} — To be confirmed`
          )
          .join("\n"),
        isTbc: true,
        confirmedCount: 0,
        excludedCount: unresolved.length,
        editedByUser: false,
      };
    }

    const matched = findings.filter((f) => meta.categories.includes(f.category));
    // Strict rule: ONLY Confirmed items backed by evidence enter committed brief sections
    const confirmed = matched.filter(
      (f) => f.status === "confirmed" && f.evidence.length > 0
    );
    const excluded = matched.filter(
      (f) => !(f.status === "confirmed" && f.evidence.length > 0)
    );

    if (confirmed.length === 0) {
      return {
        id: makeSectionId(meta.key),
        key: meta.key,
        title: meta.title,
        content: "To be confirmed",
        isTbc: true,
        confirmedCount: 0,
        excludedCount: excluded.length,
        editedByUser: false,
      };
    }

    const content =
      meta.key === "overview"
        ? `${projectName ? `${projectName}: ` : ""}${confirmed
            .map((f) => `${f.detail}${f.addedByUser ? " [Added by you]" : ""}`)
            .join(" ")}`
        : confirmed
            .map(
              (f) =>
                `• ${f.title}: ${f.detail}${f.addedByUser ? " [Added by you]" : ""}`
            )
            .join("\n");

    return {
      id: makeSectionId(meta.key),
      key: meta.key,
      title: meta.title,
      content,
      isTbc: false,
      confirmedCount: confirmed.length,
      excludedCount: excluded.length,
      editedByUser: false,
    };
  });
}

/**
 * Generates an actionable readiness checklist from current findings.
 */
export function buildBriefChecklist(findings: Finding[]): ChecklistItem[] {
  const items: ChecklistItem[] = [
    {
      id: `chk-${Math.random().toString(36).slice(2, 9)}`,
      text: "Verify every Confirmed item against its highlighted verbatim source quote",
      category: "Evidence Review",
      checked: false,
      addedByUser: false,
    },
    {
      id: `chk-${Math.random().toString(36).slice(2, 9)}`,
      text: "Review and send top 5 prioritized client questions manually before quoting",
      category: "Client Alignment",
      checked: false,
      addedByUser: false,
    },
  ];

  for (const f of findings) {
    if (f.status === "confirmed") {
      items.push({
        id: `chk-${Math.random().toString(36).slice(2, 9)}`,
        text: `Confirm delivery scope: ${f.title}`,
        category: f.category,
        checked: false,
        addedByUser: false,
        findingId: f.id,
      });
    } else if (f.status === "unclear") {
      items.push({
        id: `chk-${Math.random().toString(36).slice(2, 9)}`,
        text: `Clarify before kickoff: ${f.title}`,
        category: f.category,
        checked: false,
        addedByUser: false,
        findingId: f.id,
      });
    }
  }

  return items.slice(0, 12);
}

/**
 * Exports the live (including user-edited!) Project Brief to clean Markdown,
 * preserving evidence references, `To be confirmed` markers, and `Added by you` tags.
 */
export function buildProjectBriefMarkdown(state: BriefAnalysisState): string {
  const confirmed = state.findings.filter((f) => f.status === "confirmed");
  const unclear = state.findings.filter((f) => f.status === "unclear");
  const missing = state.findings.filter((f) => f.status === "missing");
  const topQuestions = state.questions.slice(0, 5);

  const lines: string[] = [
    `# ${state.projectName || "Project Scope Brief"}`,
    ``,
    `> Generated with **BriefReady** (Evidence-Backed Scope Intelligence)  `,
    `> Date: ${new Date(state.analyzedAt).toLocaleDateString()} · Engine: ${
      state.engineMode === "rules_only"
        ? "Rules-Only Fallback (Local)"
        : "Gemini Structured Extraction"
    } · Language: ${state.detectedLanguage === "hinglish" ? "Hinglish → English" : "English"}`,
    ``,
    `**Scope Status:** ${confirmed.length} Confirmed · ${unclear.length} Unclear · ${missing.length} Missing`,
    ``,
    `> *Committed brief sections use **Confirmed** findings with verified source quotes only. Unresolved items are marked \`To be confirmed\`. Manual review is recommended.*`,
    ``,
    `---`,
    ``,
  ];

  for (const sec of state.briefSections) {
    lines.push(
      `## ${sec.title}${sec.editedByUser ? " *(Edited by you)*" : ""}`
    );
    lines.push(``);
    lines.push(sec.content);
    if (sec.excludedCount > 0 && sec.key !== "openItems") {
      lines.push(``);
      lines.push(
        `*_${sec.excludedCount} unconfirmed item(s) excluded pending client confirmation._*`
      );
    }
    lines.push(``);
  }

  if (state.checklist.length > 0) {
    lines.push(`## Scope Readiness Checklist`);
    lines.push(``);
    for (const item of state.checklist) {
      lines.push(
        `- [${item.checked ? "x" : " "}] ${item.text}${
          item.addedByUser ? " *(Added by you)*" : ""
        }`
      );
    }
    lines.push(``);
  }

  if (topQuestions.length > 0) {
    lines.push(`## Top 5 Prioritized Client Questions`);
    lines.push(``);
    topQuestions.forEach((q, idx) => {
      lines.push(
        `${idx + 1}. **${q.question}**${q.addedByUser ? " *(Added by you)*" : ""}  `
      );
      lines.push(`   _${q.category} · ${q.whyItMatters}_`);
    });
    lines.push(``);
  }

  const findingsWithQuotes = state.findings.filter((f) => f.evidence.length > 0);
  if (findingsWithQuotes.length > 0) {
    lines.push(`## Evidence Appendix (Verified Source Quotes)`);
    lines.push(``);
    findingsWithQuotes.forEach((f) => {
      lines.push(
        `- **${f.title}** (\`${f.status.toUpperCase()}\`${
          f.addedByUser ? ", Added by you" : ""
        })`
      );
      f.evidence.forEach((q) => {
        lines.push(
          `  > "${q.text}" _(chars ${q.start}–${q.end})_${
            q.isNonEnglish && q.englishGloss ? ` · EN: ${q.englishGloss}` : ""
          }`
        );
      });
    });
    lines.push(``);
  }

  if (state.conflicts.length > 0) {
    lines.push(`## Client Reply Conflicts`);
    lines.push(``);
    state.conflicts.forEach((c) => {
      lines.push(
        `- **${c.topic}** (\`${c.severity.toUpperCase()}\` · Status: \`${c.resolution}\`)`
      );
      lines.push(`  - Original: "${c.originalQuote.text}"`);
      lines.push(`  - Reply: "${c.replyQuote.text}"`);
    });
    lines.push(``);
  }

  lines.push(`---`);
  lines.push(
    `*Privacy: BriefReady processes requests without server-side storage and never emails clients automatically.*`
  );

  return lines.join("\n");
}
