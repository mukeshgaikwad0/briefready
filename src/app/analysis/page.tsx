"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileText,
  GitCompareArrows,
  MessageSquareMore,
  Plus,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyStateGate } from "@/components/EmptyStateGate";
import { SourceHighlighter } from "@/components/SourceHighlighter";
import { FindingCard } from "@/components/FindingCard";
import { HinglishBadge, RulesOnlyBadge } from "@/components/StatusBadge";
import { useBriefReady } from "@/context/BriefReadyContext";
import { FindingCategory, FindingStatus } from "@/types/briefready";

const CATEGORIES: FindingCategory[] = [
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
];

export default function AnalysisDashboardPage() {
  const {
    analysis,
    hydrated,
    activeQuoteId,
    activeFindingId,
    setActiveQuote,
    updateFinding,
    addUserFinding,
    deleteFinding,
  } = useBriefReady();

  const [statusFilter, setStatusFilter] = useState<"all" | FindingStatus | "user">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceTab, setSourceTab] = useState<"original" | "reply">("original");
  const [mobilePane, setMobilePane] = useState<"source" | "findings">("findings");
  const [addModalOpen, setAddModalOpen] = useState(false);

  // Add finding form state
  const [newTitle, setNewTitle] = useState("");
  const [newDetail, setNewDetail] = useState("");
  const [newCategory, setNewCategory] = useState<FindingCategory>("Deliverable");
  const [newStatus, setNewStatus] = useState<FindingStatus>("unclear");
  const [newQuote, setNewQuote] = useState("");
  const [newQuestion, setNewQuestion] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  const counts = useMemo(() => {
    if (!analysis) return { all: 0, confirmed: 0, unclear: 0, missing: 0, user: 0, quotes: 0 };
    return {
      all: analysis.findings.length,
      confirmed: analysis.findings.filter((f) => f.status === "confirmed").length,
      unclear: analysis.findings.filter((f) => f.status === "unclear").length,
      missing: analysis.findings.filter((f) => f.status === "missing").length,
      user: analysis.findings.filter((f) => f.addedByUser).length,
      quotes: analysis.findings.reduce((acc, f) => acc + f.evidence.length, 0),
    };
  }, [analysis]);

  const filteredFindings = useMemo(() => {
    if (!analysis) return [];
    return analysis.findings.filter((f) => {
      if (statusFilter === "user" && !f.addedByUser) return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "user" &&
        f.status !== statusFilter
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${f.title} ${f.detail} ${f.category} ${f.evidence
          .map((e) => e.text)
          .join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [analysis, statusFilter, searchQuery]);

  if (!hydrated) {
    return (
      <AppShell>
        <div className="mx-auto max-w-[1440px] px-4 py-12 text-sm text-slate-500">
          Loading workspace...
        </div>
      </AppShell>
    );
  }

  if (!analysis) {
    return (
      <AppShell>
        <EmptyStateGate screenTitle="Analysis Dashboard" redirectAfterSample="/analysis" />
      </AppShell>
    );
  }

  const handleSelectQuoteFromRight = (
    quoteId: string,
    findingId: string,
    source: "original" | "reply"
  ) => {
    setSourceTab(source);
    setActiveQuote(quoteId, findingId);
    // Switch to source pane automatically on mobile so user sees highlight
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobilePane("source");
    }
  };

  const handleSelectQuoteFromLeft = (quoteId: string, findingId: string) => {
    setActiveQuote(quoteId, findingId);
    const el = document.getElementById(`finding-${findingId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobilePane("findings");
    }
  };

  const handleAddFindingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDetail.trim()) {
      setAddError("Please provide both a title and a concise description.");
      return;
    }
    const res = addUserFinding({
      title: newTitle,
      detail: newDetail,
      category: newCategory,
      status: newStatus,
      evidenceSnippet: newQuote,
      linkedQuestion: newQuestion,
    });
    if (!res.ok) {
      setAddError(res.error || "Could not add finding.");
      return;
    }
    setNewTitle("");
    setNewDetail("");
    setNewCategory("Deliverable");
    setNewStatus("unclear");
    setNewQuote("");
    setNewQuestion("");
    setAddError(null);
    setAddModalOpen(false);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        {/* Compact Top Summary Header */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-royal">
                Step 2 of 5 · Evidence Review
              </span>
              {analysis.detectedLanguage === "hinglish" && <HinglishBadge />}
              {analysis.engineMode === "rules_only" && <RulesOnlyBadge />}
            </div>
            <h1 className="mt-1 truncate text-xl font-bold text-navy">
              {analysis.projectName}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
              <span>
                <strong className="text-teal-700">{counts.confirmed}</strong> Confirmed
              </span>
              <span>
                <strong className="text-amber-700">{counts.unclear}</strong> Unclear
              </span>
              <span>
                <strong className="text-slate-700">{counts.missing}</strong> Missing
              </span>
              <span>
                <strong className="text-royal">{counts.quotes}</strong> Source quotes
              </span>
              {counts.user > 0 && (
                <span>
                  <strong className="text-royal">{counts.user}</strong> Added by you
                </span>
              )}
            </div>
            {counts.all > 0 && (
              <div
                className="mt-2.5 flex h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-100"
                title="Scope confidence distribution"
              >
                <div
                  className="h-full bg-teal-500 transition-all duration-300"
                  style={{ width: `${(counts.confirmed / counts.all) * 100}%` }}
                />
                <div
                  className="h-full bg-amber-400 transition-all duration-300"
                  style={{ width: `${(counts.unclear / counts.all) * 100}%` }}
                />
                <div
                  className="h-full bg-slate-300 transition-all duration-300"
                  style={{ width: `${(counts.missing / counts.all) * 100}%` }}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy transition hover:border-royal/40 hover:bg-blue-50/40"
            >
              <Plus className="h-3.5 w-3.5 text-royal" />
              Add Finding
            </button>
            <Link
              href="/questions"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy transition hover:bg-slate-50"
            >
              <MessageSquareMore className="h-3.5 w-3.5 text-amber-600" />
              Top 5 Questions
            </Link>
            <Link
              href="/brief"
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800"
            >
              <FileText className="h-3.5 w-3.5 text-teal-400" />
              Open Project Brief
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Rules-only fallback notice */}
        {analysis.engineMode === "rules_only" && analysis.rulesFallbackReason && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-slate-300 bg-slate-100/80 px-4 py-2.5 text-xs text-slate-700">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
            <span>
              <strong>Rules-Only Fallback active:</strong> {analysis.rulesFallbackReason} You can refine labels, edit summaries, or add missing findings manually.
            </span>
          </div>
        )}

        {/* Mobile pane switcher */}
        <div className="mt-4 flex rounded-xl bg-slate-200/80 p-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePane("source")}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              mobilePane === "source" ? "bg-white text-navy shadow-xs" : "text-slate-600"
            }`}
          >
            Original Message ({counts.quotes})
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("findings")}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              mobilePane === "findings" ? "bg-white text-navy shadow-xs" : "text-slate-600"
            }`}
          >
            Extracted Findings ({counts.all})
          </button>
        </div>

        {/* SIGNATURE SPLIT-SCREEN DASHBOARD */}
        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT: Persistent Original Client Message with Highlighted Evidence */}
          <section
            className={`${
              mobilePane === "source" ? "flex" : "hidden"
            } lg:flex lg:col-span-5 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:sticky lg:top-[84px] lg:h-[calc(100vh-110px)]`}
            aria-label="Original client message"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-sm font-bold text-navy">Original Client Message</h2>
                <p className="text-[11px] text-slate-500">
                  Always visible · Verbatim evidence highlights
                </p>
              </div>
              {analysis.replyText && (
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setSourceTab("original")}
                    className={`rounded-md px-2.5 py-1 transition ${
                      sourceTab === "original"
                        ? "bg-white text-navy shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Original
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceTab("reply")}
                    className={`rounded-md px-2.5 py-1 transition ${
                      sourceTab === "reply"
                        ? "bg-white text-navy shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Reply
                  </button>
                </div>
              )}
            </div>

            <div className="min-h-[380px] flex-1 overflow-hidden">
              <SourceHighlighter
                text={
                  sourceTab === "reply" && analysis.replyText
                    ? analysis.replyText
                    : analysis.originalText
                }
                sourceType={sourceTab === "reply" && analysis.replyText ? "reply" : "original"}
                findings={analysis.findings}
                activeQuoteId={activeQuoteId}
                activeFindingId={activeFindingId}
                detectedLanguage={analysis.detectedLanguage}
                onSelectQuote={handleSelectQuoteFromLeft}
              />
            </div>
          </section>

          {/* RIGHT: Extracted Findings, Editable Labels, Quotes & Client Questions */}
          <section
            className={`${
              mobilePane === "findings" ? "flex" : "hidden"
            } lg:flex lg:col-span-7 flex-col`}
            aria-label="Extracted findings"
          >
            {/* Filter & search toolbar */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "all", label: `All (${counts.all})` },
                      { key: "confirmed", label: `Confirmed (${counts.confirmed})` },
                      { key: "unclear", label: `Unclear (${counts.unclear})` },
                      { key: "missing", label: `Missing (${counts.missing})` },
                      ...(counts.user > 0
                        ? [{ key: "user", label: `Added by you (${counts.user})` }]
                        : []),
                    ] as { key: "all" | FindingStatus | "user"; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        statusFilter === tab.key
                          ? "bg-navy text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-navy"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter findings..."
                    className="w-full rounded-lg border border-slate-200 bg-canvas/50 py-1.5 pl-8 pr-3 text-xs text-navy placeholder:text-slate-400 focus:border-royal focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Findings list */}
            <div className="mt-4 space-y-3">
              {filteredFindings.length > 0 ? (
                filteredFindings.map((finding) => (
                  <FindingCard
                    key={finding.id}
                    finding={finding}
                    isActive={activeFindingId === finding.id}
                    activeQuoteId={activeQuoteId}
                    onSelectQuote={handleSelectQuoteFromRight}
                    onUpdate={updateFinding}
                    onDelete={deleteFinding}
                  />
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  No findings match the current filter.
                </div>
              )}
            </div>

            {/* Bottom next-step prompt */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
              <div className="text-xs text-slate-600">
                <p className="font-bold text-navy">Ready to share or follow up?</p>
                <p className="mt-0.5">
                  Project Brief automatically uses Confirmed points only and marks open items{" "}
                  <span className="font-semibold text-navy">To be confirmed</span>.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/reply"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <GitCompareArrows className="h-3.5 w-3.5 text-royal" />
                  Check Client Reply
                </Link>
                <Link
                  href="/brief"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-royal px-3.5 py-2 text-xs font-semibold text-white hover:bg-royal-600"
                >
                  Continue to Brief
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Add Finding Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddFindingSubmit}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-navy">Add Manual Finding</h2>
                <p className="text-xs text-slate-500">
                  Will be clearly tagged as{" "}
                  <span className="font-semibold text-royal">Added by you</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Title *</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Accessibility compliance (WCAG 2.1 AA)"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-royal focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Detail *
                </label>
                <textarea
                  rows={2}
                  value={newDetail}
                  onChange={(e) => setNewDetail(e.target.value)}
                  placeholder="Describe the requirement or open gap clearly."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-royal focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as FindingCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm focus:border-royal focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Label
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as FindingStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm focus:border-royal focus:outline-none"
                  >
                    <option value="unclear">Unclear</option>
                    <option value="missing">Missing</option>
                    <option value="confirmed">Confirmed (needs quote)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Verbatim Source Quote (required if Confirmed)
                </label>
                <input
                  type="text"
                  value={newQuote}
                  onChange={(e) => setNewQuote(e.target.value)}
                  placeholder="Paste exact phrase from the original message..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-royal focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Suggested Question (optional)
                </label>
                <input
                  type="text"
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  placeholder="What should we ask the client?"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-royal focus:outline-none"
                />
              </div>

              {addError && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                  {addError}
                </p>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Add to Analysis
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
