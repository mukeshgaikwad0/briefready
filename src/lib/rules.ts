/**
 * Deterministic vague-term and ambiguity detection rules for English and Hinglish.
 * Used to catch soft, non-committal, or subjective statements that should be
 * labeled "Unclear" and clarified with the client before committing scope.
 */

export interface VagueTermRule {
  term: string;
  category: "timeline" | "budget" | "quality" | "scope" | "conditional" | "hinglish";
  reason: string;
  pattern: RegExp;
}

export interface VagueTermMatch {
  term: string;
  matchedText: string;
  category: VagueTermRule["category"];
  reason: string;
  start: number;
  end: number;
}

export const VAGUE_TERM_RULES: VagueTermRule[] = [
  { term: "as soon as possible / asap", category: "timeline", reason: "No concrete launch date or sprint duration.", pattern: /\b(as soon as possible|asap)\b/gi },
  { term: "sometime", category: "timeline", reason: "Unbounded target window.", pattern: /\bsometime\b/gi },
  { term: "later", category: "timeline", reason: "Deferred decision with no owner or deadline.", pattern: /\blater\b/gi },
  { term: "next week / month", category: "timeline", reason: "Relative date without calendar anchor.", pattern: /\b(next week|next month|agle mahine)\b/gi },
  { term: "approx / around / roughly", category: "budget", reason: "Estimate range rather than approved cap.", pattern: /\b(approx(?:imately)?|around|roughly|rough|about)\b/gi },
  { term: "depending on scope", category: "budget", reason: "Conditional budget contingent on unapproved scope.", pattern: /\bdepending on scope\b/gi },
  { term: "haven't locked / not approved", category: "budget", reason: "Formal budget sign-off is still pending.", pattern: /\b(haven't locked|not locked|no budget|pending approval)\b/gi },
  { term: "maybe / might / could / probably", category: "conditional", reason: "Tentative language — not a firm requirement.", pattern: /\b(maybe|might|probably|possibly|perhaps|ideally)\b/gi },
  { term: "etc. / and more", category: "scope", reason: "Open-ended list creates uncontrolled scope creep.", pattern: /\b(etc\.?|and more|and similar|stuff like)\b/gi },
  { term: "premium / modern / super fast", category: "quality", reason: "Subjective quality bar without measurable acceptance criteria.", pattern: /\b(super fast|premium|modern|sleek|like top apps|world[- ]class|user[- ]friendly|best practices)\b/gi },
  { term: "assume", category: "conditional", reason: "Implicit assumption requiring explicit client confirmation.", pattern: /\bassume(?:s|d)?\b/gi },
  { term: "tbd / tbc", category: "conditional", reason: "Explicitly marked undecided.", pattern: /\b(tbd|tbc|to be decided|to be confirmed)\b/gi },
  { term: "soch rahe", category: "hinglish", reason: "Tentative Hinglish phrasing ('thinking about').", pattern: /\bsoch rahe\b/gi },
  { term: "dekh lenge", category: "hinglish", reason: "Deferred Hinglish phrasing ('we will see later').", pattern: /\bdekh lenge\b/gi },
  { term: "best hai", category: "hinglish", reason: "Soft target phrasing ('would be best'), not hard deadline.", pattern: /\bbest hai\b/gi },
  { term: "jaldi / fatafat", category: "hinglish", reason: "Urgency word without concrete deadline.", pattern: /\b(jaldi|fatafat)\b/gi },
];

/**
 * Finds all vague or non-committal terms inside a snippet or full message,
 * returning exact character offsets inside the provided text.
 */
export function detectVagueTerms(text: string): VagueTermMatch[] {
  const matches: VagueTermMatch[] = [];
  const seen = new Set<string>();

  for (const rule of VAGUE_TERM_RULES) {
    rule.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.pattern.exec(text)) !== null) {
      const start = m.index;
      const end = m.index + m[0].length;
      const key = `${start}:${end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push({
        term: rule.term,
        matchedText: m[0],
        category: rule.category,
        reason: rule.reason,
        start,
        end,
      });
    }
  }

  matches.sort((a, b) => a.start - b.start);
  return matches;
}

/**
 * Quick boolean check for whether a requirement statement contains ambiguity.
 */
export function isStatementVague(statement: string): boolean {
  return detectVagueTerms(statement).length > 0;
}

/**
 * Deterministic check confirming whether a sentence declares an explicit exclusion.
 */
export function isExplicitExclusion(statement: string): boolean {
  return /\b(not redesigning|out of scope|no native|abhi nahi|not including|excluding|won't include|nahi chahiye|do not build|don't build|without)\b/i.test(
    statement
  );
}
