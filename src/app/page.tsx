"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  GitCompareArrows,
  Languages,
  Lock,
  MessageSquareMore,
  Quote,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BrandMark } from "@/components/AppShell";
import { Button, Card } from "@/components/ui";
import { SAMPLE_REQUESTS } from "@/lib/sample-requests";
import { useBriefReady } from "@/context/BriefReadyContext";

const FEATURES = [
  {
    icon: Quote,
    title: "Exact Evidence Traceability",
    description:
      "Every Confirmed and Unclear finding links to a clickable verbatim quote with deterministic character offsets inside the original message.",
  },
  {
    icon: ShieldCheck,
    title: "Strict Anti-Hallucination Guardrails",
    description:
      "Unsupported assumptions are never labeled Confirmed. Briefs include Confirmed items only; open gaps stay marked “To be confirmed”.",
  },
  {
    icon: MessageSquareMore,
    title: "Top 5 Prioritized Questions",
    description:
      "Risk-ranks the five most critical missing or ambiguous items with one-click copy buttons for email, Slack, or WhatsApp.",
  },
  {
    icon: GitCompareArrows,
    title: "Client Reply & Conflict Check",
    description:
      "Compare follow-up replies side-by-side against original scope to catch changed budgets, compressed timelines, and contradictions.",
  },
  {
    icon: Languages,
    title: "Hinglish → English Extraction",
    description:
      "Paste Hinglish WhatsApp briefs and receive structured English requirements paired with original-language verbatim quotes.",
  },
  {
    icon: Lock,
    title: "Zero Auto-Send · Multi-Tenant Ready",
    description:
      "Use standalone with zero login and no server storage — or upgrade into a Supabase RLS-isolated Agency Workspace.",
  },
];

const JOURNEY = [
  { step: "01", title: "Paste Request", desc: "Email, Slack, or Hinglish WhatsApp note" },
  { step: "02", title: "Analyze", desc: "Extract Confirmed, Unclear & Missing" },
  { step: "03", title: "Review Evidence", desc: "Click quotes to highlight exact source" },
  { step: "04", title: "Edit Brief", desc: "Confirmed points only + TBC markers" },
  { step: "05", title: "Copy Questions", desc: "Top 5 client questions, manual send" },
];

const HERO_PREVIEWS = {
  saas: {
    label: "SaaS",
    sampleId: "saas-onboarding",
    source: [
      { text: "We need a ", hi: null },
      { text: "4-step guided onboarding wizard", hi: "teal" as const },
      { text: " and ", hi: null },
      { text: "Google Workspace SSO", hi: "teal" as const },
      { text: ". Launch in ", hi: null },
      { text: "about 6 to 8 weeks, maybe sooner", hi: "amber" as const },
      { text: ". Leadership mentioned ", hi: null },
      { text: "around $25k–$35k depending on scope", hi: "amber" as const },
      { text: ".", hi: null },
    ],
    cards: [
      { status: "Confirmed", tone: "teal", tag: "Deliverable", title: "4-step onboarding wizard + SSO", quote: "“4-step guided onboarding wizard”" },
      { status: "Unclear", tone: "amber", tag: "Budget", title: "Unapproved range ($25k–$35k)", quote: "Marked “To be confirmed” in brief" },
      { status: "Missing", tone: "slate", tag: "Security", title: "Enterprise SAML / SOC 2 scope", quote: "No supporting quote found" },
    ],
  },
  hinglish: {
    label: "Hinglish → EN",
    sampleId: "bakery-hinglish",
    source: [
      { text: "Bhai, ", hi: null },
      { text: "online ordering website banwani hai", hi: "teal" as const },
      { text: " aur ", hi: null },
      { text: "UPI / Razorpay se payment chahiye", hi: "teal" as const },
      { text: ". Budget ", hi: null },
      { text: "approx 1.5 lakh soch rahe hain", hi: "amber" as const },
      { text: ". Mobile app abhi nahi chahiye.", hi: null },
    ],
    cards: [
      { status: "Confirmed", tone: "teal", tag: "Hinglish → EN", title: "Online bakery ordering + UPI/Razorpay", quote: "“UPI / Razorpay se payment chahiye”" },
      { status: "Unclear", tone: "amber", tag: "Budget", title: "Tentative budget ₹1.5L", quote: "“approx 1.5 lakh soch rahe hain”" },
      { status: "Missing", tone: "slate", tag: "Delivery", title: "Delivery radius & refund policy", quote: "Auto-queued in Top 5 questions" },
    ],
  },
  fintech: {
    label: "FinTech",
    sampleId: "fintech-portal",
    source: [
      { text: "Need an internal portal with ", hi: null },
      { text: "Procurement → Legal → CFO workflow", hi: "teal" as const },
      { text: " and ", hi: null },
      { text: "full audit log + CSV export", hi: "teal" as const },
      { text: ". We assume you'll follow ", hi: null },
      { text: "best practices for encryption", hi: "amber" as const },
      { text: ".", hi: null },
    ],
    cards: [
      { status: "Confirmed", tone: "teal", tag: "Deliverable", title: "3-stage approval + audit log", quote: "“full audit log + CSV export”" },
      { status: "Unclear", tone: "amber", tag: "Compliance", title: "Undefined security standard", quote: "“best practices for encryption”" },
      { status: "Missing", tone: "slate", tag: "Budget", title: "Approved Phase 1 budget", quote: "Excluded from committed brief" },
    ],
  },
};

export default function LandingPage() {
  const router = useRouter();
  const { runAnalysis, isAnalyzing } = useBriefReady();
  const [previewKey, setPreviewKey] = useState<keyof typeof HERO_PREVIEWS>("saas");

  const activePreview = HERO_PREVIEWS[previewKey];

  const handleTrySample = async (id: string) => {
    const sample = SAMPLE_REQUESTS.find((s) => s.id === id);
    if (!sample) return;
    try {
      await runAnalysis({
        projectName: sample.projectName,
        clientText: sample.text,
        engineMode: "smart",
        consentGiven: true,
        sampleId: sample.id,
      });
      router.push("/analysis");
    } catch {
      // toast handled by context
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-slate-900">
      {/* Crisp 60px top nav */}
      <header className="sticky top-0 z-20 border-b border-border-subtle bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[60px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandMark />
          <div className="hidden md:flex items-center gap-7 text-[13px] font-medium text-slate-600">
            <a href="#workflow" className="transition hover:text-navy">Workflow</a>
            <a href="#features" className="transition hover:text-navy">Capabilities</a>
            <a href="#privacy" className="transition hover:text-navy">Architecture</a>
          </div>
          <div className="flex items-center gap-2.5">
            <Link href="/app" className="hidden sm:inline-flex">
              <Button variant="secondary" size="sm" iconLeft={<Building2 className="h-3.5 w-3.5 text-royal" />}>
                Agency Workspace
              </Button>
            </Link>
            <Link href="/input">
              <Button size="sm" iconRight={<ArrowRight className="h-3.5 w-3.5" />}>
                Analyze Request
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-grid-subtle">
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pt-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(11,23,48,0.04)]">
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                Enterprise Scope Intelligence Platform
              </div>

              <h1 className="mt-5 text-4xl font-bold tracking-[-0.03em] text-navy sm:text-[50px] sm:leading-[1.08]">
                Turn raw client messages into{" "}
                <span className="text-royal">evidence-backed briefs.</span>
              </h1>

              <p className="mt-5 max-w-xl text-[16px] leading-[1.65] text-slate-600">
                BriefReady extracts structured requirements from emails, Slack threads, and
                Hinglish WhatsApp notes — linking every claim to its exact source quote,
                surfacing gaps, and drafting briefs your delivery team can trust.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/input">
                  <Button size="lg" iconRight={<ArrowRight className="h-4 w-4" />}>
                    Analyze Request
                  </Button>
                </Link>
                <Button
                  variant="secondary"
                  size="lg"
                  loading={isAnalyzing}
                  iconLeft={<Sparkles className="h-4 w-4 text-royal" />}
                  onClick={() => handleTrySample(activePreview.sampleId)}
                >
                  Open Live Demo
                </Button>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                  Deterministic quote offsets
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                  Multi-tenant RLS ready
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                  Never auto-sends to clients
                </span>
              </div>
            </div>

            {/* Interactive Product Preview */}
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-elevated">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-navy px-4 py-2.5">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
                    <FileText className="h-3.5 w-3.5 text-teal-400" />
                    Split-Screen Evidence View
                  </div>
                  <div className="inline-flex rounded-lg bg-white/10 p-0.5">
                    {(Object.keys(HERO_PREVIEWS) as Array<keyof typeof HERO_PREVIEWS>).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setPreviewKey(k)}
                        className={`rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition ${
                          previewKey === k
                            ? "bg-white text-navy"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        {HERO_PREVIEWS[k].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                  <div className="bg-slate-50/70 p-5">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-slate-400">
                      Original Client Message
                    </p>
                    <p className="mt-3 text-[12.5px] leading-[1.9] text-slate-700">
                      “
                      {activePreview.source.map((seg, i) =>
                        seg.hi === "teal" ? (
                          <mark
                            key={i}
                            className="rounded-[4px] border-b-2 border-teal-500 bg-teal-100/90 px-0.5 font-medium text-navy"
                          >
                            {seg.text}
                          </mark>
                        ) : seg.hi === "amber" ? (
                          <mark
                            key={i}
                            className="rounded-[4px] border-b-2 border-amber-500 bg-amber-100/90 px-0.5 font-medium text-navy"
                          >
                            {seg.text}
                          </mark>
                        ) : (
                          <span key={i}>{seg.text}</span>
                        )
                      )}
                      ”
                    </p>
                  </div>

                  <div className="space-y-2.5 p-4">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-slate-400">
                      Verified Findings
                    </p>
                    {activePreview.cards.map((c) => {
                      const dot =
                        c.tone === "teal"
                          ? "bg-teal-500"
                          : c.tone === "amber"
                          ? "bg-amber-500"
                          : "bg-slate-400";
                      const badge =
                        c.tone === "teal"
                          ? "bg-teal-50 text-teal-800 ring-teal-200"
                          : c.tone === "amber"
                          ? "bg-amber-50 text-amber-800 ring-amber-200"
                          : "bg-slate-100 text-slate-700 ring-slate-200";
                      const cardCls =
                        c.tone === "slate"
                          ? "border-dashed border-slate-300 bg-slate-50/70"
                          : "border-slate-200 bg-white";
                      return (
                        <div key={c.title} className={`rounded-xl border p-3 ${cardCls}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${badge}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                              {c.status}
                            </span>
                            <span className="text-[10px] font-medium text-slate-400">{c.tag}</span>
                          </div>
                          <p className="mt-1.5 text-[12px] font-semibold text-navy">{c.title}</p>
                          <p className="mt-0.5 text-[11px] italic text-slate-500">{c.quote}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 text-[11px]">
                  <span className="font-medium text-slate-500">
                    Try this sample in the full analyzer
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTrySample(activePreview.sampleId)}
                    className="font-semibold text-royal hover:underline"
                  >
                    Launch {activePreview.label} →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Strip */}
      <section id="workflow" className="border-y border-border-subtle bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-royal">
                Core Experience
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-navy">
                Calm, repeatable scoping — built for real delivery teams.
              </h2>
            </div>
            <Link href="/input" className="text-[13px] font-semibold text-royal hover:underline">
              Start a request →
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {JOURNEY.map((item) => (
              <div
                key={item.step}
                className="rounded-[14px] border border-border-subtle bg-canvas/70 p-4"
              >
                <span className="tabular-nums inline-flex h-7 w-7 items-center justify-center rounded-lg bg-navy text-[11px] font-bold text-teal-400">
                  {item.step}
                </span>
                <h3 className="mt-3 text-[13.5px] font-semibold text-navy">{item.title}</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-royal">
            Capabilities
          </p>
          <h2 className="mt-1 text-3xl font-bold tracking-[-0.025em] text-navy">
            Enterprise discipline for every incoming request
          </h2>
          <p className="mt-2.5 text-[15px] leading-relaxed text-slate-500">
            Designed for agencies, studios, and product teams who need verifiable clarity
            before committing budget or timelines.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title} hoverable className="p-6">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-royal">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-navy">
                  {feat.title}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
                  {feat.description}
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Architecture Banner */}
      <section id="privacy" className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-navy px-6 py-10 text-white sm:px-10 sm:py-12">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-teal-300 ring-1 ring-white/10">
                <Lock className="h-3 w-3" />
                Privacy-First · Multi-Tenant Ready
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-[-0.02em] sm:text-3xl">
                Strict evidence integrity. Zero surprise data exposure.
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-slate-300">
                Start immediately in standalone session-only mode, or run a full multi-tenant
                Agency Workspace backed by Supabase PostgreSQL Row Level Security, immutable
                inbound messages, and encrypted webhook credentials.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link href="/input">
                <Button variant="accent" size="lg" iconRight={<ArrowRight className="h-4 w-4" />}>
                  Analyze Request
                </Button>
              </Link>
              <Link href="/app">
                <Button
                  variant="secondary"
                  size="lg"
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  Open Workspace
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
