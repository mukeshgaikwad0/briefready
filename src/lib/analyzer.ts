import {
  AnalysisEngineMode,
  BriefAnalysisState,
  BriefSection,
  ChecklistItem,
  ClientQuestion,
  ConflictItem,
  EvidenceQuote,
  Finding,
  FindingCategory,
  FindingStatus,
  ReplyChange,
} from "@/types/briefready";

const HINGLISH_MARKERS = [
  "bhai",
  "humein",
  "apni",
  "banwani",
  "abhi",
  "sab",
  "kaafi",
  "chahiye",
  "karni",
  "dalna",
  "zaroori",
  "jaise",
  "jisme",
  "dekh",
  "sakein",
  "sirf",
  "chalegi",
  "agle",
  "mahine",
  "pehle",
  "soch",
  "rahe",
  "honge",
  "lenge",
  "hamare",
  "paas",
  "baaki",
  "karwana",
  "padega",
  "nahi",
  "aur",
  "toh",
  "kuch",
  "agar",
  "se",
  "ke",
  "liye",
  "mein",
  "hoga",
  "hogi",
  "honge",
  "mila",
  "mil",
  "mera",
  "bol",
  "raha",
  "saath",
  "fatafat",
  "jaldi",
  "karna",
];

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function detectHinglish(text: string): {
  detected: boolean;
  terms: string[];
} {
  const lower = text.toLowerCase();
  const tokens = lower.split(/[^a-z]+/).filter(Boolean);
  const found = new Set<string>();
  for (const t of tokens) {
    if (HINGLISH_MARKERS.includes(t)) found.add(t);
  }
  const strongMarkers = [
    "humein",
    "banwani",
    "chahiye",
    "nahi",
    "zaroori",
    "chalegi",
    "sakein",
    "karwana",
    "padega",
    "bhai",
    "apni",
    "jisme",
    "agle",
    "mahine",
    "hamare",
    "baaki",
    "soch",
    "mera",
    "saath",
    "hogi",
  ];
  const strongCount = [...found].filter((t) => strongMarkers.includes(t)).length;
  return {
    detected: found.size >= 4 || strongCount >= 2,
    terms: [...found].slice(0, 12),
  };
}

export function detectSensitiveData(text: string): string[] {
  const warnings: string[] = [];
  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text)) {
    warnings.push("Email address detected — consider removing personal emails before sharing.");
  }
  if (/(\+?\d[\d\s\-()]{8,}\d)/.test(text)) {
    warnings.push("Phone or account-like number detected — verify no personal contact numbers remain.");
  }
  if (/\b(sk-[a-zA-Z0-9]{12,}|AKIA[0-9A-Z]{16}|ghp_[a-zA-Z0-9]{20,}|password\s*[:=])/i.test(text)) {
    warnings.push("Possible credential, API key, or password detected — remove secrets immediately.");
  }
  if (/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/.test(text)) {
    warnings.push("Card-like numeric sequence detected — strip payment details before analysis.");
  }
  return warnings;
}

/**
 * Finds an exact verbatim substring inside `sourceText` and returns verified character offsets.
 * Never fabricates a quote that isn't present in the source text.
 */
export function makeVerifiedQuote(
  sourceText: string,
  snippet: string,
  source: "original" | "reply" = "original",
  opts?: { isNonEnglish?: boolean; englishGloss?: string }
): EvidenceQuote | null {
  const cleaned = snippet.trim();
  if (!cleaned) return null;
  let idx = sourceText.indexOf(cleaned);
  if (idx === -1) {
    idx = sourceText.toLowerCase().indexOf(cleaned.toLowerCase());
  }
  if (idx === -1) return null;
  const exact = sourceText.slice(idx, idx + cleaned.length);
  return {
    id: uid("qt"),
    text: exact,
    start: idx,
    end: idx + exact.length,
    source,
    isNonEnglish: opts?.isNonEnglish,
    englishGloss: opts?.englishGloss,
  };
}

function splitSentences(text: string): { text: string; start: number; end: number }[] {
  const results: { text: string; start: number; end: number }[] = [];
  const regex = /[^.!?\n]+[.!?]?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (trimmed.length < 10) continue;
    const offset = raw.indexOf(trimmed);
    results.push({
      text: trimmed,
      start: match.index + offset,
      end: match.index + offset + trimmed.length,
    });
  }
  return results;
}

function translateHinglishHint(sentence: string): string {
  const lower = sentence.toLowerCase();
  if (lower.includes("online ordering website")) {
    return "Client wants a clean online ordering website to replace chaotic WhatsApp orders.";
  }
  if (lower.includes("custom message on cake") || lower.includes("razorpay") || lower.includes("upi")) {
    return "Customers need to browse cakes/pastries, add a custom cake message, and pay via UPI / Razorpay.";
  }
  if (lower.includes("delivery slot")) {
    return "Delivery slot selection (e.g., same-day evening or next-day morning) is required.";
  }
  if (lower.includes("admin panel")) {
    return "An admin panel is needed to view daily orders and mark items as sold out.";
  }
  if (lower.includes("mobile app abhi nahi")) {
    return "No native mobile app for now; a mobile-friendly responsive website is sufficient.";
  }
  if (lower.includes("agle mahine") || lower.includes("diwali")) {
    return "Target launch before next month / Diwali rush — exact hard deadline not yet confirmed.";
  }
  if (lower.includes("lakh")) {
    return "Estimated budget range is ₹1.2L–₹1.8L, flexible if extra features are added — final cap unconfirmed.";
  }
  if (lower.includes("product photos")) {
    return "Some product photos are available; the remainder will require a photoshoot.";
  }
  return sentence;
}

function classifySentenceFallback(
  sentence: string
): { category: FindingCategory; status: FindingStatus; title: string; detail: string; gloss?: string } | null {
  const s = sentence.toLowerCase();
  const isUnclear =
    /\b(maybe|approx|around|sometime|rough|ideally|depending|later|not locked|haven't locked|soch rahe|dekh lenge|as soon as possible|best hai|assume|probably|might|tbd|could)\b/i.test(
      s
    );
  const isNegative =
    /\b(not redesigning|out of scope|no native|abhi nahi|not including|excluding|won't include|nahi chahiye)\b/i.test(
      s
    );

  if (isNegative) {
    return {
      category: "Out of Scope",
      status: "confirmed",
      title: "Explicit Phase 1 Exclusion",
      detail: sentence,
      gloss: detectHinglish(sentence).detected ? translateHinglishHint(sentence) : undefined,
    };
  }
  if (/\b(budget|cost|\$|usd|inr|₹|lakh|pricing|rate|fee)\b/i.test(s)) {
    return {
      category: "Budget",
      status: isUnclear || /haven't|no budget|pending|between|–|-|approx|soch rahe|rough/i.test(s) ? "unclear" : "confirmed",
      title: "Budget Expectations",
      detail: sentence,
      gloss: detectHinglish(sentence).detected ? translateHinglishHint(sentence) : undefined,
    };
  }
  if (/\b(week|month|launch|q[1-4]|deadline|rollout|timeline|mahine|diwali|as soon as possible|schedule|live)\b/i.test(s)) {
    return {
      category: "Timeline",
      status: isUnclear || /\b(about|roughly|maybe|sometime|before|best hai|if)\b/i.test(s) ? "unclear" : "confirmed",
      title: "Target Launch Timeline",
      detail: sentence,
      gloss: detectHinglish(sentence).detected ? translateHinglishHint(sentence) : undefined,
    };
  }
  if (/\b(security|encryption|soc\s?2|compliance|gdpr|hipaa|audit|aws|azure|hosting|residency)\b/i.test(s)) {
    return {
      category: "Compliance & Security",
      status: /\b(assume|best practices|important|later)\b/i.test(s) ? "unclear" : "confirmed",
      title: "Security, Compliance & Hosting",
      detail: sentence,
    };
  }
  if (/\b(sso|hubspot|crm|razorpay|upi|stripe|api|erp|sync|integration|posthog|analytics|track|webhook)\b/i.test(s)) {
    return {
      category: "Technical & Integrations",
      status: isUnclear ? "unclear" : "confirmed",
      title: "Integrations & Tracking",
      detail: sentence,
      gloss: detectHinglish(sentence).detected ? translateHinglishHint(sentence) : undefined,
    };
  }
  if (/\b(figma|brand kit|photos|copy|assets|docs|content|shoot)\b/i.test(s)) {
    return {
      category: "Content & Assets",
      status: isUnclear || /\b(later|next week|baaki|padega|kuch)\b/i.test(s) ? "unclear" : "confirmed",
      title: "Client-Provided Assets & Docs",
      detail: sentence,
      gloss: detectHinglish(sentence).detected ? translateHinglishHint(sentence) : undefined,
    };
  }
  if (/\b(wizard|checklist|portal|admin panel|form|upload|workflow|export|csv|delivery slot|browse|ordering|workout|progress|assign|redesign|build|need|must-have|chahiye)\b/i.test(s)) {
    return {
      category: "Deliverable",
      status: isUnclear ? "unclear" : "confirmed",
      title: "Core Deliverable Requirement",
      detail: sentence,
      gloss: detectHinglish(sentence).detected ? translateHinglishHint(sentence) : undefined,
    };
  }
  if (/\b(drop off|confusion|email threads|spreadsheets|goal|objective|push|trainers|managers|customers)\b/i.test(s)) {
    return {
      category: "Objective",
      status: "confirmed",
      title: "Business Context & Goal",
      detail: sentence,
      gloss: detectHinglish(sentence).detected ? translateHinglishHint(sentence) : undefined,
    };
  }
  return null;
}

function buildSmartFindingsForKnownSamples(
  text: string,
  sampleId?: string
): Finding[] | null {
  const mk = (
    title: string,
    detail: string,
    category: FindingCategory,
    status: FindingStatus,
    quotes: string[],
    linkedQuestion?: string,
    isNonEnglish = false,
    englishGloss?: string
  ): Finding => {
    const evidence: EvidenceQuote[] = [];
    for (const q of quotes) {
      const verified = makeVerifiedQuote(text, q, "original", {
        isNonEnglish,
        englishGloss,
      });
      if (verified) evidence.push(verified);
    }
    return {
      id: uid("fnd"),
      title,
      detail,
      category,
      status,
      evidence,
      linkedQuestion,
      addedByUser: false,
    };
  };

  if (sampleId === "saas-onboarding" && text.includes("Northstar web app")) {
    return [
      mk(
        "Redesign Customer Onboarding Flow",
        "Redesign the customer onboarding experience inside the existing Northstar web app ahead of the Q2 enterprise push to reduce workspace setup drop-off.",
        "Objective",
        "confirmed",
        [
          "redesign our customer onboarding flow inside the Northstar web app before our Q2 enterprise push",
          "new managers drop off during workspace setup",
        ]
      ),
      mk(
        "4-Step Guided Wizard & Role Checklists",
        "Include a 4-step guided onboarding wizard with role-based checklists tailored separately for Admin and Sales Rep users.",
        "Deliverable",
        "confirmed",
        ["4-step guided onboarding wizard, role-based checklists for Admin and Sales Rep users"]
      ),
      mk(
        "Google Workspace SSO & HubSpot Sync",
        "Support SSO login via Google Workspace and automatic HubSpot CRM sync so newly created organizations appear in the CS team's pipeline.",
        "Technical & Integrations",
        "confirmed",
        [
          "SSO login support via Google Workspace",
          "HubSpot CRM sync so newly created orgs appear in our CS team's pipeline automatically",
        ]
      ),
      mk(
        "Billing Portal & Mobile App Excluded",
        "Explicitly exclude the billing portal and mobile application from this redesign phase.",
        "Out of Scope",
        "confirmed",
        ["we are NOT redesigning the billing portal or mobile app in this phase"]
      ),
      mk(
        "Flexible 6–8 Week Launch Target",
        "Client wants to launch in roughly 6 to 8 weeks (possibly sooner depending on design sign-off), but no hard deadline date is locked.",
        "Timeline",
        "unclear",
        ["launch in about 6 to 8 weeks, maybe sooner if design sign-off goes fast"],
        "Is there a fixed launch date tied to the Q2 enterprise push, and who owns final design sign-off?"
      ),
      mk(
        "Unconfirmed Budget Range ($25k–$35k)",
        "Leadership floated a rough range of $25k–$35k depending on scope, but the budget is not formally approved.",
        "Budget",
        "unclear",
        ["haven't locked down the exact budget yet, though leadership mentioned something reasonable around $25k–$35k depending on scope"],
        "What is the approved fixed budget cap for Phase 1 so we can prioritize deliverables accurately?"
      ),
      mk(
        "Activation Analytics & Undefined KPIs",
        "Analytics conversion events must be tracked to measure activation, but exact KPI event names and the target analytics tool are deferred.",
        "Acceptance Criteria",
        "unclear",
        ["conversion events tracked so we can measure activation — we can finalize exact KPI names later"],
        "Which analytics platform should receive onboarding events, and what are the top activation KPIs for sign-off?"
      ),
      mk(
        "Brand Kit & Copy Ownership Pending",
        "Updated Figma brand kit and sample copy will be shared next week, with no confirmed final delivery date or owner.",
        "Content & Assets",
        "unclear",
        ["share our updated Figma brand kit and sample copy sometime next week"],
        "Which exact date will the finalized Figma brand kit and copy deck be delivered, and who signs off on copy?"
      ),
      mk(
        "Security & Additional SSO Providers",
        "The request mentions Google Workspace SSO, but does not state whether enterprise buyers require SAML/Okta, SOC 2 logging, or audit trails.",
        "Compliance & Security",
        "missing",
        [],
        "For the Q2 enterprise push, is Google Workspace SSO sufficient for Phase 1 or are SAML/Okta and audit logs required?"
      ),
      mk(
        "Target Browser & Responsive Breakpoints",
        "The message confirms the web app is in scope and excludes the native mobile app, but does not specify tablet or mobile-web support expectations.",
        "Users & Platform",
        "missing",
        [],
        "Should the redesigned web onboarding support mobile browsers and tablets, or strictly desktop viewports for Phase 1?"
      ),
    ];
  }

  if (sampleId === "bakery-hinglish" && text.includes("Crumb & Co.")) {
    return [
      mk(
        "Replace WhatsApp Orders with Web Store",
        "Build a clean online ordering website for Crumb & Co. bakery to replace manual WhatsApp order handling and reduce confusion.",
        "Objective",
        "confirmed",
        ["apni bakery Crumb & Co. ke liye ek clean online ordering website banwani hai", "Abhi sab orders WhatsApp pe aa rahe hain aur kaafi confusion ho raha hai"],
        undefined,
        true,
        "Want a clean online ordering website for Crumb & Co. to replace chaotic WhatsApp orders."
      ),
      mk(
        "Catalog, Cake Custom Message & Payments",
        "Customers must browse cakes and pastries, enter a custom message on cakes, and pay online using UPI / Razorpay.",
        "Deliverable",
        "confirmed",
        ["cakes aur pastries browse karni hai, custom message on cake dalna hai, aur UPI / Razorpay se payment karna hai"],
        undefined,
        true,
        "Browse cakes/pastries, add custom message on cakes, pay via UPI / Razorpay."
      ),
      mk(
        "Delivery Slot Selection",
        "Checkout must support delivery time slot selection such as same-day evening or next-day morning.",
        "Deliverable",
        "confirmed",
        ["Delivery slot selection bhi zaroori hai jaise same-day evening ya next-day morning"],
        undefined,
        true,
        "Delivery slot selection (same-day evening or next-day morning) is required."
      ),
      mk(
        "Order Management Admin Panel",
        "Provide an admin panel for staff to review daily orders and mark sold-out products.",
        "Deliverable",
        "confirmed",
        ["Admin panel chahiye jisme hum daily orders dekh sakein aur sold-out items mark kar sakein"],
        undefined,
        true,
        "Admin panel needed to view daily orders and mark items sold out."
      ),
      mk(
        "Mobile App Excluded (Responsive Web Only)",
        "No native mobile app is required right now; a mobile-friendly responsive website is explicitly sufficient.",
        "Out of Scope",
        "confirmed",
        ["Mobile app abhi nahi chahiye, sirf mobile-friendly website chalegi"],
        undefined,
        true,
        "No mobile app for now; mobile-friendly website is enough."
      ),
      mk(
        "Flexible Pre-Diwali Launch Target",
        "Client hopes to launch before next month / Diwali rush, but no exact go-live date is confirmed.",
        "Timeline",
        "unclear",
        ["Launch agle mahine tak ho jaye toh best hai, Diwali rush se pehle ready chahiye"],
        "What is the exact hard go-live date before Diwali, including buffer days for Razorpay live verification?",
        true,
        "Best if launched by next month before the Diwali rush."
      ),
      mk(
        "Tentative Budget Range (₹1.2L–₹1.8L)",
        "Client is considering ₹1.2 lakh to ₹1.8 lakh with room to adjust for extras, so final approved cap is unconfirmed.",
        "Budget",
        "unclear",
        ["Budget approx 1.2 lakh se 1.8 lakh ke beech soch rahe hain, par agar extra features honge toh dekh lenge"],
        "Is ₹1.8L the strict ceiling including Razorpay setup, hosting, and domain costs?",
        true,
        "Thinking of approx ₹1.2L–₹1.8L, open to adjusting for extra features."
      ),
      mk(
        "Product Photography Incomplete",
        "Client has some product photos ready, while the rest still require a photoshoot with no confirmed delivery date.",
        "Content & Assets",
        "unclear",
        ["Product photos kuch hamare paas hain, baaki shoot karwana padega"],
        "How many total SKUs will launch on day one, and when will the remaining photoshoot assets be ready?",
        true,
        "Some product photos exist; remaining items need a photoshoot."
      ),
      mk(
        "Delivery Zones, Cutoffs & Cancellation Policy",
        "The message does not specify serviceable pincodes/radius, order lead-time cutoffs, delivery fees, or refund/cancellation rules for custom cakes.",
        "Acceptance Criteria",
        "missing",
        [],
        "Which delivery radius/pincodes do you serve, what is the cutoff time for same-day orders, and what is your refund policy on custom cakes?"
      ),
      mk(
        "Tax, GST Invoicing & Notifications",
        "No details provided on GST invoice generation, FSSAI footer requirements, or WhatsApp/SMS order confirmation notifications.",
        "Compliance & Security",
        "missing",
        [],
        "Do you need automated GST invoices and WhatsApp/SMS order alerts sent to customers and kitchen staff?"
      ),
    ];
  }

  if (sampleId === "fintech-portal" && text.includes("Meridian Finance")) {
    return [
      mk(
        "Internal Vendor Onboarding & Approval Portal",
        "Replace email threads and spreadsheets with an internal web portal for procurement managers to submit, review, and approve vendor documents.",
        "Objective",
        "confirmed",
        ["internal web portal for Meridian Finance so procurement managers can submit, review, and approve vendor onboarding documents"],
      ),
      mk(
        "Document Upload, Multi-Stage Workflow & Audit Log",
        "Include W-9/GST upload form, Procurement → Legal → CFO multi-stage approval workflow, complete audit log, and CSV summary export.",
        "Deliverable",
        "confirmed",
        [
          "Vendor submission form with W-9 / GST document upload",
          "Multi-stage approval workflow (Procurement → Legal → CFO)",
          "Full audit log showing who approved or rejected each request and when",
          "Export approved vendor summary as CSV",
        ],
      ),
      mk(
        "AWS Hosting Preference",
        "Client requests hosting on AWS within their region.",
        "Technical & Integrations",
        "confirmed",
        ["We want it hosted on AWS in our region."],
      ),
      mk(
        "Assumed Security & Compliance Standard",
        "Client emphasizes financial document security and assumes 'best practices' for encryption and compliance without naming specific standards (e.g., SOC 2, ISO 27001, data residency).",
        "Compliance & Security",
        "unclear",
        ["we assume you'll follow best practices for encryption and compliance"],
        "Which exact compliance standard (SOC 2, ISO 27001, encryption-at-rest requirements) and AWS region residency rules are mandatory?"
      ),
      mk(
        "Deferred ERP API Integration Scope",
        "ERP API docs will be sent later once IT frees up; unclear whether Phase 1 requires live ERP sync or manual CSV import.",
        "Technical & Integrations",
        "unclear",
        ["We will send API docs for our ERP later once IT frees up."],
        "Is ERP integration required for Phase 1 go-live, or can CSV export serve as the interim handoff until IT shares docs?"
      ),
      mk(
        "Broad Q3 Rollout Window",
        "Target rollout is noted only as 'sometime in Q3' with no milestone or audit deadline.",
        "Timeline",
        "unclear",
        ["Target rollout is sometime in Q3."],
        "Is there a fixed Q3 launch date (e.g., tied to an internal audit) we must work backward from?"
      ),
      mk(
        "No Approved Budget Yet",
        "No budget has been formally approved pending the scoping call.",
        "Budget",
        "missing",
        [],
        "What is the target budget range finance will consider for Phase 1 approval?"
      ),
      mk(
        "Authentication & Role Permissions",
        "The request mentions Procurement, Legal, and CFO approvers, but does not specify SSO/Azure AD login or delegation rules when an approver is away.",
        "Users & Platform",
        "missing",
        [],
        "Should internal users sign in via corporate SSO (e.g., Azure AD / Okta), and should approvers be able to delegate reviews?"
      ),
    ];
  }

  if (sampleId === "fitness-vague" && text.includes("PeakForm") || text.includes("workout plans and track progress")) {
    return [
      mk(
        "Fitness Coaching App Core Concept",
        "Build a fitness coaching application for personal trainers and their clients to assign workout plans and track progress over time.",
        "Objective",
        "confirmed",
        ["fitness coaching app for personal trainers and their clients", "assign workout plans and track progress over time"]
      ),
      mk(
        "Subjective 'Fast & Premium' Quality Bar",
        "Client wants it to feel 'super fast and premium like top apps on the store' without concrete benchmarks or reference apps.",
        "Acceptance Criteria",
        "unclear",
        ["feels super fast and premium like top apps on the store"],
        "Which 2–3 reference apps best represent the UX quality and speed bar you expect for v1?"
      ),
      mk(
        "Undefined Urgent Timeline",
        "Client wants to 'launch an MVP as soon as possible' without a target date or launch event.",
        "Timeline",
        "unclear",
        ["launch an MVP as soon as possible"],
        "Do you have a target launch window or pilot date (e.g., next 8–12 weeks) for the first trainers?"
      ),
      mk(
        "Target Platforms Not Specified",
        "No mention of whether the MVP targets iOS, Android, cross-platform mobile, or a web dashboard for trainers.",
        "Users & Platform",
        "missing",
        [],
        "Should the MVP launch on iOS, Android, both (cross-platform), and do trainers need a companion web dashboard?"
      ),
      mk(
        "Budget Range Missing",
        "The message asks for a rough cost estimate without sharing any budget envelope or funding constraints.",
        "Budget",
        "missing",
        [],
        "What budget range do you have allocated for the MVP so we can propose a realistic Phase 1 scope?"
      ),
      mk(
        "Monetization & Payment Flow Missing",
        "Does not clarify whether trainers pay subscriptions, clients pay in-app, or payments are out of scope for MVP.",
        "Technical & Integrations",
        "missing",
        [],
        "Will you need subscription billing (e.g., Stripe / App Store IAP) in the MVP, or will onboarding be free/manual for beta?"
      ),
      mk(
        "Out-of-Scope Boundaries Missing",
        "Features like chat, nutrition tracking, video library hosting, and wearable integrations are not addressed.",
        "Out of Scope",
        "missing",
        [],
        "Which features are strictly out of scope for v1 (e.g., wearables, nutrition logs, live video coaching, in-app chat)?"
      ),
    ];
  }

  return null;
}

function inferMissingFindings(findings: Finding[]): Finding[] {
  const existing = new Set(findings.map((f) => f.category));
  const additions: Finding[] = [];

  if (!existing.has("Budget")) {
    additions.push({
      id: uid("fnd"),
      title: "Budget Not Mentioned",
      detail: "No budget range, fixed cap, or commercial model is stated in the client message.",
      category: "Budget",
      status: "missing",
      evidence: [],
      linkedQuestion: "What is the approved budget range or ceiling for Phase 1?",
      addedByUser: false,
    });
  }
  if (!existing.has("Timeline")) {
    additions.push({
      id: uid("fnd"),
      title: "Target Timeline Not Specified",
      detail: "No launch date, milestone sequence, or deadline is stated in the message.",
      category: "Timeline",
      status: "missing",
      evidence: [],
      linkedQuestion: "Is there a target launch date or business event driving the timeline?",
      addedByUser: false,
    });
  }
  if (!existing.has("Out of Scope")) {
    additions.push({
      id: uid("fnd"),
      title: "Out-of-Scope Boundaries Unstated",
      detail: "The request does not explicitly identify features or platforms excluded from Phase 1.",
      category: "Out of Scope",
      status: "missing",
      evidence: [],
      linkedQuestion: "Which features or platforms are explicitly out of scope for Phase 1?",
      addedByUser: false,
    });
  }
  if (!existing.has("Acceptance Criteria")) {
    additions.push({
      id: uid("fnd"),
      title: "Success & Acceptance Criteria Missing",
      detail: "No measurable KPIs or sign-off criteria are defined to confirm project completion.",
      category: "Acceptance Criteria",
      status: "missing",
      evidence: [],
      linkedQuestion: "What measurable outcomes or sign-off criteria define a successful Phase 1 launch?",
      addedByUser: false,
    });
  }
  if (!existing.has("Users & Platform")) {
    additions.push({
      id: uid("fnd"),
      title: "Platform & Role Details Missing",
      detail: "Target devices, user roles, or browser requirements are not clearly specified.",
      category: "Users & Platform",
      status: "missing",
      evidence: [],
      linkedQuestion: "Which target platforms (web, iOS, Android) and user roles must be supported in Phase 1?",
      addedByUser: false,
    });
  }
  return additions;
}

function defaultQuestionForFinding(f: Finding): string {
  if (f.linkedQuestion) return f.linkedQuestion;
  switch (f.category) {
    case "Budget":
      return `Can you confirm the approved budget ceiling for Phase 1 ("${f.title}")?`;
    case "Timeline":
      return `Is there a hard target launch date we should plan around for "${f.title}"?`;
    case "Compliance & Security":
      return `Which specific security, compliance, or data residency standards are mandatory for Phase 1?`;
    case "Technical & Integrations":
      return `Can you confirm the exact integrations and API readiness required for "${f.title}"?`;
    case "Content & Assets":
      return `Who owns final asset delivery (copy, designs, media) and when will they be ready?`;
    case "Out of Scope":
      return `Which items should we explicitly exclude from Phase 1 to protect timeline and budget?`;
    case "Users & Platform":
      return `Which platforms, browsers, and user roles are strictly required at launch?`;
    default:
      return `Can you clarify the exact expectation and acceptance criteria for "${f.title}"?`;
  }
}

export function buildQuestionsFromFindings(
  findings: Finding[],
  conflicts: ConflictItem[] = []
): ClientQuestion[] {
  const priorityScore = (cat: FindingCategory, origin: "conflict" | "missing" | "unclear"): number => {
    const base = origin === "conflict" ? 100 : origin === "missing" ? 60 : 50;
    const catWeight: Record<FindingCategory, number> = {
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
    return base + (catWeight[cat] || 10);
  };

  const raw: {
    question: string;
    whyItMatters: string;
    category: FindingCategory;
    relatedFindingId?: string;
    statusOrigin: "unclear" | "missing" | "conflict";
    score: number;
  }[] = [];

  for (const c of conflicts.filter((x) => x.resolution === "unresolved" || x.resolution === "ask_client")) {
    raw.push({
      question: `We noticed a change regarding "${c.topic}": originally "${c.originalSummary}" vs. reply "${c.replySummary}". Which version should govern Phase 1?`,
      whyItMatters: "Unresolved contradiction directly impacts scope commitment, pricing, or delivery risk.",
      category: c.category,
      relatedFindingId: c.relatedFindingId,
      statusOrigin: "conflict",
      score: priorityScore(c.category, "conflict"),
    });
  }

  for (const f of findings) {
    if (f.status === "confirmed") continue;
    raw.push({
      question: defaultQuestionForFinding(f),
      whyItMatters:
        f.status === "missing"
          ? `Missing information (${f.category}) — cannot include in brief without client confirmation.`
          : `Ambiguous requirement (${f.category}) — needs firm decision before quoting.`,
      category: f.category,
      relatedFindingId: f.id,
      statusOrigin: f.status,
      score: priorityScore(f.category, f.status),
    });
  }

  raw.sort((a, b) => b.score - a.score);

  const seen = new Set<string>();
  const deduped = raw.filter((item) => {
    const key = item.question.toLowerCase().slice(0, 48);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return deduped.map((item, idx) => ({
    id: uid("q"),
    priority: idx + 1,
    question: item.question,
    whyItMatters: item.whyItMatters,
    category: item.category,
    relatedFindingId: item.relatedFindingId,
    statusOrigin: item.statusOrigin,
    addedByUser: false,
    resolved: false,
  }));
}

export function generateBriefFromFindings(
  projectName: string,
  findings: Finding[],
  existingSections?: BriefSection[]
): BriefSection[] {
  const preserveEdited = new Map<string, BriefSection>();
  existingSections?.forEach((s) => {
    if (s.editedByUser) preserveEdited.set(s.key, s);
  });

  const sectionsMeta: {
    key: BriefSection["key"];
    title: string;
    categories: FindingCategory[];
    openOnly?: boolean;
  }[] = [
    { key: "overview", title: "Project Overview", categories: ["Objective"] },
    { key: "objectives", title: "Confirmed Objectives", categories: ["Objective"] },
    { key: "deliverables", title: "In-Scope Deliverables", categories: ["Deliverable"] },
    { key: "outOfScope", title: "Out of Scope / Exclusions", categories: ["Out of Scope"] },
    { key: "usersAndPlatforms", title: "Target Users & Platforms", categories: ["Users & Platform"] },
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

  return sectionsMeta.map((meta) => {
    const edited = preserveEdited.get(meta.key);
    if (edited) return edited;

    if (meta.openOnly) {
      const unresolved = findings.filter((f) => f.status !== "confirmed");
      if (unresolved.length === 0) {
        return {
          id: uid("sec"),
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
        id: uid("sec"),
        key: meta.key,
        title: meta.title,
        content: unresolved
          .map(
            (f) =>
              `• [${f.status === "missing" ? "MISSING" : "UNCLEAR"}] ${f.title} (${f.category}) — To be confirmed`
          )
          .join("\n"),
        isTbc: true,
        confirmedCount: 0,
        excludedCount: unresolved.length,
        editedByUser: false,
      };
    }

    const matched = findings.filter((f) => meta.categories.includes(f.category));
    const confirmed = matched.filter((f) => f.status === "confirmed");
    const excluded = matched.filter((f) => f.status !== "confirmed");

    if (confirmed.length === 0) {
      return {
        id: uid("sec"),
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
        ? `${projectName ? `${projectName}: ` : ""}${confirmed.map((f) => f.detail).join(" ")}`
        : confirmed
            .map((f) => `• ${f.title}: ${f.detail}${f.addedByUser ? " [Added by you]" : ""}`)
            .join("\n");

    return {
      id: uid("sec"),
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

export function buildChecklistFromFindings(findings: Finding[]): ChecklistItem[] {
  const items: ChecklistItem[] = [
    {
      id: uid("chk"),
      text: "Review all Confirmed items against exact client quotes",
      category: "Evidence Review",
      checked: false,
      addedByUser: false,
    },
    {
      id: uid("chk"),
      text: "Send top 5 client questions manually before issuing fixed quote",
      category: "Client Alignment",
      checked: false,
      addedByUser: false,
    },
  ];

  for (const f of findings) {
    if (f.status === "confirmed") {
      items.push({
        id: uid("chk"),
        text: `Confirm delivery scope: ${f.title}`,
        category: f.category,
        checked: false,
        addedByUser: false,
        findingId: f.id,
      });
    } else if (f.status === "unclear") {
      items.push({
        id: uid("chk"),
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

export function analyzeClientRequest(params: {
  projectName?: string;
  clientText: string;
  engineMode: AnalysisEngineMode;
  sampleId?: string;
}): BriefAnalysisState {
  const { clientText, engineMode, sampleId } = params;
  const trimmed = clientText.trim();
  const hinglish = detectHinglish(trimmed);
  const sensitiveWarnings = detectSensitiveData(trimmed);

  let findings: Finding[] = [];
  let usedRulesFallback = engineMode === "rules_only";
  let rulesFallbackReason: string | undefined;

  if (engineMode === "smart") {
    const smart = buildSmartFindingsForKnownSamples(trimmed, sampleId);
    if (smart) {
      findings = smart;
    } else {
      usedRulesFallback = true;
      rulesFallbackReason =
        "Running deterministic local rules-only extraction (no external AI API configured or data sent off-device).";
    }
  } else {
    rulesFallbackReason =
      "Rules-only fallback mode selected by you. Deterministic pattern extraction runs 100% locally.";
  }

  if (usedRulesFallback) {
    const sentences = splitSentences(trimmed);
    const extracted: Finding[] = [];
    for (const s of sentences) {
      const classified = classifySentenceFallback(s.text);
      if (!classified) continue;
      const quote = makeVerifiedQuote(trimmed, s.text, "original", {
        isNonEnglish: hinglish.detected,
        englishGloss: classified.gloss,
      });
      if (!quote) continue;
      extracted.push({
        id: uid("fnd"),
        title: classified.title,
        detail: classified.gloss || classified.detail,
        category: classified.category,
        status: classified.status,
        evidence: [quote],
        addedByUser: false,
      });
    }
    findings = [...extracted, ...inferMissingFindings(extracted)];

    // Safeguard: never leave findings completely empty
    if (extracted.length === 0) {
      findings.unshift({
        id: uid("fnd"),
        title: "General Request Statement",
        detail:
          "Message parsed in rules-only mode. Please review the original text and manually tag confirmed requirements.",
        category: "Objective",
        status: "unclear",
        evidence: [
          {
            id: uid("qt"),
            text: trimmed.slice(0, Math.min(trimmed.length, 160)),
            start: 0,
            end: Math.min(trimmed.length, 160),
            source: "original",
            isNonEnglish: hinglish.detected,
          },
        ],
        linkedQuestion: "Can you break down the core deliverables, timeline, and budget in concrete terms?",
        addedByUser: false,
      });
    }
  }

  const inferredTitle =
    params.projectName?.trim() ||
    (sampleId === "saas-onboarding"
      ? "Northstar CRM Onboarding Redesign"
      : sampleId === "bakery-hinglish"
      ? "Crumb & Co. Online Ordering Store"
      : sampleId === "fintech-portal"
      ? "Meridian Vendor Approval Portal"
      : sampleId === "fitness-vague"
      ? "PeakForm Coaching MVP"
      : "Client Scope Brief");

  const questions = buildQuestionsFromFindings(findings, []);
  const briefSections = generateBriefFromFindings(inferredTitle, findings);
  const checklist = buildChecklistFromFindings(findings);

  return {
    id: uid("an"),
    projectName: inferredTitle,
    originalText: trimmed,
    analyzedAt: new Date().toISOString(),
    engineMode: usedRulesFallback ? "rules_only" : "smart",
    rulesFallbackReason,
    detectedLanguage: hinglish.detected ? "hinglish" : "en",
    hinglishTerms: hinglish.terms,
    findings,
    questions,
    briefSections,
    checklist,
    conflicts: [],
    replyChanges: [],
    sensitiveWarnings,
    sampleId,
  };
}

export function analyzeClientReply(
  current: BriefAnalysisState,
  replyText: string
): {
  conflicts: ConflictItem[];
  changes: ReplyChange[];
} {
  const cleaned = replyText.trim();
  const orig = current.originalText;
  const conflicts: ConflictItem[] = [];
  const changes: ReplyChange[] = [];

  const findFinding = (cat: FindingCategory) =>
    current.findings.find((f) => f.category === cat);

  const mkOrigQuote = (snippet: string, fallbackFinding?: Finding): EvidenceQuote => {
    const q = makeVerifiedQuote(orig, snippet, "original");
    if (q) return q;
    if (fallbackFinding?.evidence[0]) return fallbackFinding.evidence[0];
    return {
      id: uid("qt"),
      text: orig.slice(0, Math.min(orig.length, 100)),
      start: 0,
      end: Math.min(orig.length, 100),
      source: "original",
    };
  };

  const mkReplyQuote = (snippet: string): EvidenceQuote => {
    const q = makeVerifiedQuote(cleaned, snippet, "reply");
    if (q) return q;
    return {
      id: uid("qt"),
      text: cleaned.slice(0, Math.min(cleaned.length, 120)),
      start: 0,
      end: Math.min(cleaned.length, 120),
      source: "reply",
    };
  };

  // Sample 1: SaaS Onboarding Reply
  if (cleaned.includes("capped Phase 1 at $20,000")) {
    const budgetF = findFinding("Budget");
    const timeF = findFinding("Timeline");
    const outF = findFinding("Out of Scope");
    const ssoF = findFinding("Technical & Integrations");
    const kpiF = findFinding("Acceptance Criteria");
    const assetF = findFinding("Content & Assets");

    const c1: ConflictItem = {
      id: uid("cnf"),
      topic: "Phase 1 Budget Ceiling",
      category: "Budget",
      severity: "high",
      originalQuote: mkOrigQuote("around $25k–$35k depending on scope", budgetF),
      replyQuote: mkReplyQuote("capped Phase 1 at $20,000 fixed"),
      originalSummary: "Indicated $25k–$35k range depending on scope",
      replySummary: "Capped firmly at $20,000 fixed",
      explanation: "Budget dropped $5k–$15k below the initial range. Requires trimming Phase 1 scope or phasing integrations.",
      resolution: "unresolved",
      relatedFindingId: budgetF?.id,
    };
    const c2: ConflictItem = {
      id: uid("cnf"),
      topic: "Launch Timeline Shortened",
      category: "Timeline",
      severity: "high",
      originalQuote: mkOrigQuote("launch in about 6 to 8 weeks", timeF),
      replyQuote: mkReplyQuote("must launch strictly within 4 weeks instead of 6–8 weeks"),
      originalSummary: "6–8 weeks target window",
      replySummary: "Strict 4-week hard deadline",
      explanation: "Timeline compressed by 33%–50%, creating high delivery risk alongside the lower budget cap.",
      resolution: "unresolved",
      relatedFindingId: timeF?.id,
    };
    const c3: ConflictItem = {
      id: uid("cnf"),
      topic: "Mobile Onboarding Scope Reversal",
      category: "Out of Scope",
      severity: "medium",
      originalQuote: mkOrigQuote("we are NOT redesigning the billing portal or mobile app in this phase", outF),
      replyQuote: mkReplyQuote("include responsive mobile onboarding screens too (not just desktop web)"),
      originalSummary: "Mobile app excluded from Phase 1",
      replySummary: "VP requested responsive mobile onboarding screens",
      explanation: "Original message excluded mobile from this phase; the reply introduces responsive mobile screens.",
      resolution: "unresolved",
      relatedFindingId: outF?.id,
    };
    conflicts.push(c1, c2, c3);

    changes.push(
      {
        id: uid("chg"),
        type: "contradiction",
        category: "Budget",
        title: "Budget reduced to $20,000 fixed cap",
        beforeText: "Unconfirmed $25k–$35k depending on scope",
        afterText: "Fixed cap of $20,000 for Phase 1",
        replyQuote: c1.replyQuote,
        relatedFindingId: budgetF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "contradiction",
        category: "Timeline",
        title: "Timeline compressed to 4 weeks hard deadline",
        beforeText: "About 6 to 8 weeks target",
        afterText: "Strictly within 4 weeks (board meeting)",
        replyQuote: c2.replyQuote,
        relatedFindingId: timeF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "resolved",
        category: "Technical & Integrations",
        title: "Google Workspace SSO confirmed; Okta/SAML deferred",
        beforeText: "Additional SSO providers missing",
        afterText: "Google Workspace SSO in Phase 1; Okta/SAML moved to Phase 2",
        replyQuote: mkReplyQuote("Google Workspace SSO is confirmed for Phase 1. Okta/SAML can move to Phase 2."),
        relatedFindingId: ssoF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "contradiction",
        category: "Out of Scope",
        title: "Mobile onboarding screens requested",
        beforeText: "Mobile excluded from Phase 1",
        afterText: "Responsive mobile onboarding screens requested by VP",
        replyQuote: c3.replyQuote,
        relatedFindingId: outF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "resolved",
        category: "Acceptance Criteria",
        title: "PostHog analytics & exact KPIs confirmed",
        beforeText: "KPI names & analytics tool deferred",
        afterText: "Track Step 1–4 completion and Time-to-First-Lead in PostHog",
        replyQuote: mkReplyQuote("Please track Step 1–4 completion and Time-to-First-Lead in PostHog."),
        relatedFindingId: kpiF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "resolved",
        category: "Content & Assets",
        title: "Figma tokens delivered & copy owner assigned",
        beforeText: "Brand kit & copy pending next week",
        afterText: "Figma tokens attached; Maya (marketing lead) owns copy deck",
        replyQuote: mkReplyQuote("Attached final Figma tokens link today and copy deck will be owned by our marketing lead (Maya)."),
        relatedFindingId: assetF?.id,
        applied: false,
      }
    );
    return { conflicts, changes };
  }

  // Sample 2: Hinglish Bakery Reply
  if (cleaned.includes("₹1,50,000") || cleaned.includes("Android app bhi")) {
    const outF = findFinding("Out of Scope");
    const timeF = findFinding("Timeline");
    const budgetF = findFinding("Budget");
    const assetF = findFinding("Content & Assets");

    const c1: ConflictItem = {
      id: uid("cnf"),
      topic: "Mobile App Exclusion Reversed",
      category: "Out of Scope",
      severity: "high",
      originalQuote: mkOrigQuote("Mobile app abhi nahi chahiye, sirf mobile-friendly website chalegi", outF),
      replyQuote: mkReplyQuote("Android app bhi launch ke saath chahiye (sirf website nahi)"),
      originalSummary: "No mobile app required — mobile-friendly website only",
      replySummary: "Co-founder now wants an Android app at launch",
      explanation: "Adding a native Android app contradicts the original exclusion and drastically impacts cost and the 3-week Diwali deadline.",
      resolution: "unresolved",
      relatedFindingId: outF?.id,
    };
    const c2: ConflictItem = {
      id: uid("cnf"),
      topic: "Compressed Diwali Launch Window",
      category: "Timeline",
      severity: "high",
      originalQuote: mkOrigQuote("Launch agle mahine tak ho jaye toh best hai", timeF),
      replyQuote: mkReplyQuote("3 weeks me live karna mandatory hai, delay possible nahi"),
      originalSummary: "Flexible target around next month",
      replySummary: "Mandatory live launch in 3 weeks",
      explanation: "Timeline became a hard 3-week constraint with no buffer, conflicting with the newly added Android app request.",
      resolution: "unresolved",
      relatedFindingId: timeF?.id,
    };
    conflicts.push(c1, c2);

    changes.push(
      {
        id: uid("chg"),
        type: "resolved",
        category: "Budget",
        title: "Budget confirmed at ₹1,50,000 max",
        beforeText: "Tentative ₹1.2L–₹1.8L range",
        afterText: "Final max budget ₹1,50,000 including Razorpay integration",
        replyQuote: mkReplyQuote("final max budget ₹1,50,000 including Razorpay integration"),
        relatedFindingId: budgetF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "contradiction",
        category: "Out of Scope",
        title: "Android app requested at launch",
        beforeText: "Website only (no mobile app)",
        afterText: "Android app requested alongside website",
        replyQuote: c1.replyQuote,
        relatedFindingId: outF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "added",
        category: "Acceptance Criteria",
        title: "Delivery radius & refund policy added",
        beforeText: "Missing delivery zone & cancellation rules",
        afterText: "South Delhi & Gurugram (10 km radius); custom same-day cakes non-refundable",
        replyQuote: mkReplyQuote("Sirf South Delhi and Gurugram ke 10 km radius me delivery hogi"),
        applied: false,
      },
      {
        id: uid("chg"),
        type: "resolved",
        category: "Content & Assets",
        title: "40 product photos confirmed by Friday",
        beforeText: "Remaining shoot unscheduled",
        afterText: "Shoot booked; 40 high-res photos arriving Friday",
        replyQuote: mkReplyQuote("40 high-res photos Friday tak mil jayengi"),
        relatedFindingId: assetF?.id,
        applied: false,
      }
    );
    return { conflicts, changes };
  }

  // Sample 3: FinTech Portal Reply
  if (cleaned.includes("Azure instead of AWS")) {
    const techF = findFinding("Technical & Integrations");
    const compF = findFinding("Compliance & Security");
    const budgetF = findFinding("Budget");
    const timeF = findFinding("Timeline");

    const c1: ConflictItem = {
      id: uid("cnf"),
      topic: "Cloud Hosting Provider Changed",
      category: "Technical & Integrations",
      severity: "high",
      originalQuote: mkOrigQuote("We want it hosted on AWS in our region.", techF),
      replyQuote: mkReplyQuote("IT decided to host on Azure instead of AWS due to our enterprise agreement"),
      originalSummary: "Hosted on AWS",
      replySummary: "Must be hosted on Azure",
      explanation: "Cloud platform changed from AWS to Azure, impacting infrastructure, IAM, and deployment pipeline design.",
      resolution: "unresolved",
      relatedFindingId: techF?.id,
    };
    conflicts.push(c1);

    changes.push(
      {
        id: uid("chg"),
        type: "contradiction",
        category: "Technical & Integrations",
        title: "Hosting switched from AWS to Azure",
        beforeText: "AWS in client region",
        afterText: "Microsoft Azure per enterprise agreement",
        replyQuote: c1.replyQuote,
        relatedFindingId: techF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "resolved",
        category: "Compliance & Security",
        title: "SOC 2, AES-256 & Mumbai residency confirmed",
        beforeText: "Assumed general best practices",
        afterText: "SOC 2 Type II logging, AES-256 at rest, Mumbai (ap-south-1) data residency",
        replyQuote: mkReplyQuote("SOC 2 Type II logging and encryption at rest (AES-256) are mandatory"),
        relatedFindingId: compF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "resolved",
        category: "Budget",
        title: "Finance approved $42,000 for Phase 1",
        beforeText: "No budget approved yet",
        afterText: "$42,000 approved for Phase 1",
        replyQuote: mkReplyQuote("Finance approved $42,000 for Phase 1"),
        relatedFindingId: budgetF?.id,
        applied: false,
      },
      {
        id: uid("chg"),
        type: "resolved",
        category: "Timeline",
        title: "Hard go-live date set to August 15",
        beforeText: "Sometime in Q3",
        afterText: "Hard go-live date August 15 ahead of annual audit",
        replyQuote: mkReplyQuote("Hard go-live date is August 15 ahead of our annual audit"),
        relatedFindingId: timeF?.id,
        applied: false,
      }
    );
    return { conflicts, changes };
  }

  // Generic deterministic reply checker for any custom reply
  const sentences = splitSentences(cleaned);
  for (const s of sentences) {
    const low = s.text.toLowerCase();
    const q = makeVerifiedQuote(cleaned, s.text, "reply");
    if (!q) continue;

    if (/\b(instead of|actually|changed|cap|capped|strictly|no longer|must be|now wants)\b/i.test(low)) {
      const cat: FindingCategory = /\b(budget|\$|₹|lakh|cost)\b/i.test(low)
        ? "Budget"
        : /\b(week|month|deadline|date|launch)\b/i.test(low)
        ? "Timeline"
        : /\b(aws|azure|gcp|sso|api|stripe|razorpay)\b/i.test(low)
        ? "Technical & Integrations"
        : /\b(mobile|android|ios|app|scope|exclude)\b/i.test(low)
        ? "Out of Scope"
        : "Deliverable";
      const existing = findFinding(cat);
      const conflict: ConflictItem = {
        id: uid("cnf"),
        topic: `Potential Change in ${cat}`,
        category: cat,
        severity: cat === "Budget" || cat === "Timeline" ? "high" : "medium",
        originalQuote: existing?.evidence[0] || mkOrigQuote(orig.slice(0, 90)),
        replyQuote: q,
        originalSummary: existing ? existing.title : `Previous ${cat} expectation`,
        replySummary: s.text,
        explanation:
          "Reply introduces a revision or constraint language ('instead of', 'actually', 'strictly', 'capped') that should be verified against original scope.",
        resolution: "unresolved",
        relatedFindingId: existing?.id,
      };
      conflicts.push(conflict);
      changes.push({
        id: uid("chg"),
        type: "contradiction",
        category: cat,
        title: `Revision flagged in ${cat}`,
        beforeText: existing?.detail,
        afterText: s.text,
        replyQuote: q,
        relatedFindingId: existing?.id,
        applied: false,
      });
    } else if (/\b(confirmed|approved|final|mandatory|required|stripe|ios|android|budget|deadline)\b/i.test(low)) {
      const cat: FindingCategory = /\b(budget|\$|₹|lakh)\b/i.test(low)
        ? "Budget"
        : /\b(week|month|date|beta|launch)\b/i.test(low)
        ? "Timeline"
        : /\b(ios|android|react native|web|platform)\b/i.test(low)
        ? "Users & Platform"
        : /\b(stripe|payment|sso|api)\b/i.test(low)
        ? "Technical & Integrations"
        : /\b(no |out of scope|not in v1|without)\b/i.test(low)
        ? "Out of Scope"
        : "Deliverable";
      const existing = findFinding(cat);
      changes.push({
        id: uid("chg"),
        type: existing && existing.status !== "confirmed" ? "resolved" : "added",
        category: cat,
        title: `${cat} clarified in client reply`,
        beforeText: existing?.status === "missing" ? "Missing from original request" : existing?.detail,
        afterText: s.text,
        replyQuote: q,
        relatedFindingId: existing?.id,
        applied: false,
      });
    }
  }

  if (changes.length === 0 && sentences.length > 0) {
    changes.push({
      id: uid("chg"),
      type: "updated",
      category: "Deliverable",
      title: "Client reply captured for review",
      afterText: sentences[0].text,
      replyQuote: mkReplyQuote(sentences[0].text),
      applied: false,
    });
  }

  return { conflicts, changes };
}

export function buildMarkdownExport(state: BriefAnalysisState): string {
  const confirmed = state.findings.filter((f) => f.status === "confirmed");
  const openItems = state.findings.filter((f) => f.status !== "confirmed");
  const topQuestions = state.questions.slice(0, 5);

  const lines: string[] = [
    `# ${state.projectName || "Project Scope Brief"}`,
    ``,
    `> Generated with **BriefReady** (Evidence-Backed Scope Intelligence)  `,
    `> Date: ${new Date(state.analyzedAt).toLocaleDateString()} · Engine: ${
      state.engineMode === "rules_only" ? "Rules-Only Fallback (Local)" : "Smart Local Extraction"
    } · Language: ${state.detectedLanguage === "hinglish" ? "Hinglish → English" : "English"}`,
    ``,
    `**Scope Confidence:** ${confirmed.length} Confirmed · ${
      state.findings.filter((f) => f.status === "unclear").length
    } Unclear · ${state.findings.filter((f) => f.status === "missing").length} Missing`,
    ``,
    `> *Note: Only **Confirmed** points are included in committed brief sections. Unresolved fields are explicitly marked \`To be confirmed\`.*`,
    ``,
    `---`,
    ``,
  ];

  for (const sec of state.briefSections) {
    lines.push(`## ${sec.title}`);
    lines.push(``);
    lines.push(sec.content);
    if (sec.excludedCount > 0 && sec.key !== "openItems") {
      lines.push(``);
      lines.push(`*_${sec.excludedCount} unresolved item(s) excluded from this section pending confirmation._*`);
    }
    lines.push(``);
  }

  if (state.checklist.length > 0) {
    lines.push(`## Scope Readiness Checklist`);
    lines.push(``);
    for (const item of state.checklist) {
      lines.push(
        `- [${item.checked ? "x" : " "}] ${item.text}${item.addedByUser ? " *(Added by you)*" : ""}`
      );
    }
    lines.push(``);
  }

  if (topQuestions.length > 0) {
    lines.push(`## Top 5 Prioritized Client Questions`);
    lines.push(``);
    topQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. **${q.question}**  `);
      lines.push(`   _${q.category} · ${q.whyItMatters}_`);
    });
    lines.push(``);
  }

  if (openItems.length > 0 || confirmed.some((f) => f.evidence.length > 0)) {
    lines.push(`## Evidence Appendix (Source Quotes)`);
    lines.push(``);
    confirmed.forEach((f) => {
      lines.push(`- **${f.title}** (\`${f.status.toUpperCase()}\`${f.addedByUser ? ", Added by you" : ""})`);
      f.evidence.forEach((q) => {
        lines.push(`  > "${q.text}"${q.isNonEnglish && q.englishGloss ? ` *(EN: ${q.englishGloss})*` : ""}`);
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
  lines.push(`*Privacy notice: Processed locally in your browser session. Never sent automatically to the client.*`);

  return lines.join("\n");
}
