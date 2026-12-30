import { describe, expect, it, beforeEach } from "vitest";
import {
  checkPortalRateLimit,
  resetPortalRateLimitsForTest,
} from "@/modules/portal/rate-limit";
import {
  computeSubmissionFingerprint,
  detectPortalSpam,
  formatConfirmationCode,
  formatPortalSubmissionMessage,
  OrgSlugSchema,
  PublicPortalSubmissionSchema,
} from "@/modules/portal/schema";

const validPayload = {
  name: "Priya Mehta",
  email: "priya@crumbandco.in",
  company: "Crumb & Co.",
  projectTitle: "Online Bakery Ordering Store",
  projectDescription:
    "We want a clean mobile-friendly online ordering website so customers stop placing orders on WhatsApp manually.",
  expectedDeliverables: "Product catalog, cake message input, UPI/Razorpay checkout, admin order panel.",
  budgetRange: "₹1.2L - ₹1.8L",
  preferredDeadline: "Before Diwali",
  consentGiven: true as const,
  runAiAnalysis: true,
  honeypot: "",
  formStartedAt: Date.now() - 10_000,
};

describe("Public Client Request Portal — validation, spam, rate limits & dedupe", () => {
  beforeEach(() => {
    resetPortalRateLimitsForTest();
  });

  it("validates organization slugs strictly", () => {
    expect(OrgSlugSchema.safeParse("northstar-studio").success).toBe(true);
    expect(OrgSlugSchema.safeParse("../admin").success).toBe(false);
    expect(OrgSlugSchema.safeParse("a").success).toBe(false);
  });

  it("accepts a valid submission and rejects missing required fields or consent", () => {
    expect(PublicPortalSubmissionSchema.safeParse(validPayload).success).toBe(true);
    expect(
      PublicPortalSubmissionSchema.safeParse({ ...validPayload, consentGiven: false }).success
    ).toBe(false);
    expect(
      PublicPortalSubmissionSchema.safeParse({ ...validPayload, email: "not-an-email" }).success
    ).toBe(false);
    expect(
      PublicPortalSubmissionSchema.safeParse({ ...validPayload, projectDescription: "Too short" })
        .success
    ).toBe(false);
  });

  it("flags honeypot bots and instant (<1.5s) automated submissions", () => {
    const now = 1_000_000;
    expect(detectPortalSpam({ honeypot: "http://spam.example", formStartedAt: now - 5000 }, now)).toEqual({
      isSpam: true,
      reason: "honeypot",
    });
    expect(detectPortalSpam({ honeypot: "", formStartedAt: now - 300 }, now)).toEqual({
      isSpam: true,
      reason: "too_fast",
    });
    expect(detectPortalSpam({ honeypot: "", formStartedAt: now - 4000 }, now)).toEqual({
      isSpam: false,
    });
  });

  it("enforces sliding-window rate limiting and recovers after the window expires", () => {
    const t0 = 10_000;
    for (let i = 0; i < 5; i++) {
      expect(checkPortalRateLimit("org:1.2.3.4", t0 + i * 1000).allowed).toBe(true);
    }
    const blocked = checkPortalRateLimit("org:1.2.3.4", t0 + 6000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Different IP is unaffected
    expect(checkPortalRateLimit("org:5.6.7.8", t0 + 6000).allowed).toBe(true);

    // Window expires after 10 min
    expect(checkPortalRateLimit("org:1.2.3.4", t0 + 10 * 60 * 1000 + 1000).allowed).toBe(true);
  });

  it("computes org-scoped deterministic fingerprints for duplicate prevention", () => {
    const fpA1 = computeSubmissionFingerprint("org-a", validPayload);
    const fpA2 = computeSubmissionFingerprint("org-a", {
      ...validPayload,
      email: "  PRIYA@CRUMBANDCO.IN ",
      projectTitle: "online  bakery ordering store",
    });
    const fpB = computeSubmissionFingerprint("org-b", validPayload);

    expect(fpA1).toBe(fpA2);
    expect(fpA1).not.toBe(fpB);
    expect(formatConfirmationCode(fpA1)).toMatch(/^BR-[A-F0-9]{8}$/);
  });

  it("formats submissions cleanly for BriefReady AI analysis while preserving exact text", () => {
    const formatted = formatPortalSubmissionMessage(validPayload);
    expect(formatted).toContain("Online Bakery Ordering Store");
    expect(formatted).toContain(validPayload.projectDescription);
    expect(formatted).toContain(validPayload.expectedDeliverables);
    expect(formatted).toContain("Budget Range: ₹1.2L - ₹1.8L");
    expect(formatted).toContain("Preferred Deadline: Before Diwali");
  });
});
