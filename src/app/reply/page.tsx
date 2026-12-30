"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  GitCompareArrows,
  Loader2,
  PlusCircle,
  Quote,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyStateGate } from "@/components/EmptyStateGate";
import { ConflictBadge, StatusBadge } from "@/components/StatusBadge";
import { useBriefReady } from "@/context/BriefReadyContext";
import { SAMPLE_BY_ID } from "@/lib/sample-requests";
import { ReplyInputSchema } from "@/types/briefready";

export default function ClientReplyPage() {
  const {
    analysis,
    hydrated,
    isCheckingReply,
    checkReply,
    resolveConflict,
    applyChangeToAnalysis,
    applyAllChanges,
    notify,
  } = useBriefReady();

  const [replyText, setReplyText] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"diff" | "updated">("diff");

  const stats = useMemo(() => {
    if (!analysis) {
      return { resolved: 0, added: 0, updated: 0, contradictions: 0, openConflicts: 0 };
    }
    return {
      resolved: analysis.replyChanges.filter((c) => c.type === "resolved").length,
      added: analysis.replyChanges.filter((c) => c.type === "added").length,
      updated: analysis.replyChanges.filter((c) => c.type === "updated").length,
      contradictions: analysis.conflicts.length,
      openConflicts: analysis.conflicts.filter((c) => c.resolution === "unresolved").length,
    };
  }, [analysis]);

  if (!hydrated) {
    return (
      <AppShell>
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-500">
          Loading conflict checker...
        </div>
      </AppShell>
    );
  }

  if (!analysis) {
    return (
      <AppShell>
        <EmptyStateGate
          screenTitle="Client Reply & Conflict Check"
          redirectAfterSample="/reply"
        />
      </AppShell>
    );
  }

  const matchingSample = analysis.sampleId ? SAMPLE_BY_ID[analysis.sampleId] : undefined;

  const handleLoadSampleReply = () => {
    if (matchingSample) {
      setReplyText(matchingSample.sampleReply);
      setErrorMsg(null);
      notify("info", "Sample client reply loaded", "Confirm consent and run Conflict Check.");
    } else {
      setReplyText(
        "Actually, our budget is capped at $15,000 fixed and we need to launch strictly within 3 weeks instead of the previous schedule. Confirmed that Google login is required."
      );
      setErrorMsg(null);
      notify("info", "Example reply loaded");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = ReplyInputSchema.safeParse({
      replyText,
      consentGiven,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || "Please check your reply text.");
      return;
    }

    await checkReply(parsed.data.replyText);
    setActiveTab("diff");
  };

  const hasResults = Boolean(analysis.replyCheckedAt);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-royal">
              Step 5 of 5 · Client Reply Loop
            </span>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy sm:text-3xl">
              Client Reply & Conflict Check
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Paste the client&apos;s follow-up message to compare it against the original request,
              surface contradictions with side-by-side quotes, and safely update your brief.
            </p>
          </div>

          <Link
            href="/brief"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
          >
            View Updated Brief
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Paste reply form */}
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="replyText"
              className="text-xs font-bold uppercase tracking-wide text-slate-500"
            >
              Client Follow-Up Reply
            </label>
            <button
              type="button"
              onClick={handleLoadSampleReply}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-royal transition hover:bg-blue-100"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {matchingSample ? "Load matching sample reply" : "Load example reply"}
            </button>
          </div>

          <textarea
            id="replyText"
            rows={6}
            value={replyText}
            onChange={(e) => {
              setReplyText(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Paste the client's reply answering your questions (English or Hinglish)..."
            className="mt-2.5 w-full rounded-xl border border-slate-200 bg-canvas/40 px-4 py-3 text-sm leading-relaxed text-navy placeholder:text-slate-400 focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
          />

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => {
                  setConsentGiven(e.target.checked);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="h-4 w-4 rounded border-slate-300 text-royal focus:ring-royal"
              />
              <span>
                I confirm sensitive data is removed and consent to local conflict checking.
              </span>
            </label>

            <button
              type="submit"
              disabled={isCheckingReply}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60"
            >
              {isCheckingReply ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking Conflicts...
                </>
              ) : (
                <>
                  <GitCompareArrows className="h-4 w-4 text-teal-400" />
                  Check Reply & Conflicts
                </>
              )}
            </button>
          </div>

          {errorMsg && (
            <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-rose-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              {errorMsg}
            </p>
          )}
        </form>

        {/* Results */}
        {hasResults && (
          <div className="mt-7 space-y-6">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
              <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-rose-700">
                  Contradictions
                </p>
                <p className="mt-1 text-2xl font-bold text-rose-800">
                  {stats.contradictions}
                </p>
                <p className="text-[11px] text-rose-700/80">
                  {stats.openConflicts} awaiting decision
                </p>
              </div>
              <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-teal-700">
                  Resolved
                </p>
                <p className="mt-1 text-2xl font-bold text-teal-800">{stats.resolved}</p>
                <p className="text-[11px] text-teal-700/80">Clarified open items</p>
              </div>
              <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-royal">
                  Newly Added
                </p>
                <p className="mt-1 text-2xl font-bold text-navy">{stats.added}</p>
                <p className="text-[11px] text-slate-600">New scope criteria</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Updates
                </p>
                <p className="mt-1 text-2xl font-bold text-navy">
                  {analysis.replyChanges.length}
                </p>
                <p className="text-[11px] text-slate-500">Total detected changes</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-slate-200/80 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("diff")}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                    activeTab === "diff"
                      ? "bg-white text-navy shadow-xs"
                      : "text-slate-600 hover:text-navy"
                  }`}
                >
                  Conflicts & Change Log
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("updated")}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                    activeTab === "updated"
                      ? "bg-white text-navy shadow-xs"
                      : "text-slate-600 hover:text-navy"
                  }`}
                >
                  Updated Analysis ({analysis.findings.length})
                </button>
              </div>

              {activeTab === "diff" &&
                analysis.replyChanges.some((c) => !c.applied && c.type !== "contradiction") && (
                  <button
                    type="button"
                    onClick={applyAllChanges}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Apply All Non-Conflicting Updates
                  </button>
                )}
            </div>

            {activeTab === "diff" ? (
              <div className="space-y-6">
                {/* Contradictory Requirements */}
                <section>
                  <h2 className="text-base font-bold text-navy">
                    Contradictory Requirements
                  </h2>
                  {analysis.conflicts.length > 0 ? (
                    <div className="mt-3 space-y-4">
                      {analysis.conflicts.map((conflict) => {
                        const resolved = conflict.resolution !== "unresolved";
                        return (
                          <article
                            key={conflict.id}
                            className={`overflow-hidden rounded-2xl border bg-white shadow-xs ${
                              resolved ? "border-teal-200" : "border-rose-200"
                            }`}
                          >
                            <div
                              className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 ${
                                resolved
                                  ? "border-teal-100 bg-teal-50/50"
                                  : "border-rose-100 bg-rose-50/60"
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <ConflictBadge severity={conflict.severity} />
                                <h3 className="text-sm font-bold text-navy">
                                  {conflict.topic}
                                </h3>
                                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                                  {conflict.category}
                                </span>
                              </div>
                              {resolved && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {conflict.resolution === "accept_reply"
                                    ? "Accepted Reply"
                                    : conflict.resolution === "keep_original"
                                    ? "Kept Original"
                                    : "Marked Unclear / Ask Client"}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                              <div className="p-4">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                  Original Request
                                </p>
                                <p className="mt-1.5 text-sm font-semibold text-navy">
                                  {conflict.originalSummary}
                                </p>
                                <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-slate-50 px-3 py-2 text-xs italic text-slate-600 ring-1 ring-slate-200/70">
                                  <Quote className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                                  <span>“{conflict.originalQuote.text}”</span>
                                </div>
                              </div>

                              <div className="p-4">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
                                  Client Reply Statement
                                </p>
                                <p className="mt-1.5 text-sm font-semibold text-navy">
                                  {conflict.replySummary}
                                </p>
                                <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-rose-50/60 px-3 py-2 text-xs italic text-rose-900 ring-1 ring-rose-200/70">
                                  <Quote className="mt-0.5 h-3 w-3 shrink-0 text-rose-500" />
                                  <span>“{conflict.replyQuote.text}”</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                              <p className="text-xs text-slate-600">{conflict.explanation}</p>
                              <div className="flex shrink-0 flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => resolveConflict(conflict.id, "keep_original")}
                                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                    conflict.resolution === "keep_original"
                                      ? "border-navy bg-navy text-white"
                                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                                  }`}
                                >
                                  Keep Original
                                </button>
                                <button
                                  type="button"
                                  onClick={() => resolveConflict(conflict.id, "accept_reply")}
                                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                    conflict.resolution === "accept_reply"
                                      ? "border-teal-600 bg-teal-600 text-white"
                                      : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
                                  }`}
                                >
                                  Accept New Reply
                                </button>
                                <button
                                  type="button"
                                  onClick={() => resolveConflict(conflict.id, "ask_client")}
                                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                    conflict.resolution === "ask_client"
                                      ? "border-amber-600 bg-amber-600 text-white"
                                      : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                  }`}
                                >
                                  Mark Unclear
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-3 flex items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50/50 p-5 text-sm text-teal-900">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" />
                      <span>
                        No direct contradictions detected between the original message and this client reply.
                      </span>
                    </div>
                  )}
                </section>

                {/* Change Log */}
                <section>
                  <h2 className="text-base font-bold text-navy">Change Log & Updates</h2>
                  <div className="mt-3 space-y-2.5">
                    {analysis.replyChanges.map((chg) => {
                      const badge =
                        chg.type === "resolved" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700 ring-1 ring-teal-200">
                            <CheckCircle2 className="h-3 w-3" /> Resolved
                          </span>
                        ) : chg.type === "added" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-royal ring-1 ring-blue-200">
                            <PlusCircle className="h-3 w-3" /> Added
                          </span>
                        ) : chg.type === "contradiction" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-rose-200">
                            <AlertTriangle className="h-3 w-3" /> Contradiction
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">
                            <RefreshCw className="h-3 w-3" /> Updated
                          </span>
                        );

                      return (
                        <div
                          key={chg.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {badge}
                              <span className="text-xs font-semibold text-slate-500">
                                {chg.category}
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm font-bold text-navy">{chg.title}</p>
                            {chg.beforeText && (
                              <p className="mt-1 text-xs text-slate-500">
                                <span className="font-semibold">Before:</span> {chg.beforeText}
                              </p>
                            )}
                            <p className="mt-0.5 text-xs text-slate-700">
                              <span className="font-semibold text-navy">After:</span>{" "}
                              {chg.afterText}
                            </p>
                          </div>

                          <div className="shrink-0">
                            {chg.applied ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700">
                                <Check className="h-3.5 w-3.5" />
                                Applied
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => applyChangeToAnalysis(chg.id)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-royal/40 hover:bg-blue-50/40"
                              >
                                Apply to Brief
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : (
              /* Updated Analysis Tab */
              <div className="space-y-2.5">
                {analysis.findings.map((f) => (
                  <div
                    key={f.id}
                    className={`rounded-xl border p-4 ${
                      f.updatedFromReply
                        ? "border-indigo-200 bg-indigo-50/30"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={f.status} />
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {f.category}
                      </span>
                      {f.updatedFromReply && (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                          Updated from Reply
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-navy">{f.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-600">{f.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
