"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Lock,
  Plus,
  SendHorizontal,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyStateGate } from "@/components/EmptyStateGate";
import { AddedByYouBadge } from "@/components/StatusBadge";
import { useBriefReady } from "@/context/BriefReadyContext";
import { formatQuestionsForCopy } from "@/lib/questions";
import { FindingCategory } from "@/types/briefready";

const CATEGORIES: FindingCategory[] = [
  "Budget",
  "Timeline",
  "Out of Scope",
  "Users & Platform",
  "Compliance & Security",
  "Technical & Integrations",
  "Deliverable",
  "Acceptance Criteria",
  "Content & Assets",
  "Objective",
];

export default function ClientQuestionsPage() {
  const {
    analysis,
    hydrated,
    updateQuestion,
    addCustomQuestion,
    copyToClipboard,
  } = useBriefReady();

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [showAll, setShowAll] = useState(false);

  // Custom question form
  const [customQ, setCustomQ] = useState("");
  const [customCat, setCustomCat] = useState<FindingCategory>("Deliverable");
  const [customWhy, setCustomWhy] = useState("");

  const topFive = useMemo(() => (analysis ? analysis.questions.slice(0, 5) : []), [analysis]);
  const extraQuestions = useMemo(
    () => (analysis ? analysis.questions.slice(5) : []),
    [analysis]
  );

  if (!hydrated) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-500">
          Loading questions...
        </div>
      </AppShell>
    );
  }

  if (!analysis) {
    return (
      <AppShell>
        <EmptyStateGate screenTitle="Client Questions" redirectAfterSample="/questions" />
      </AppShell>
    );
  }

  const handleCopyOne = async (id: string, text: string, idx: number) => {
    const ok = await copyToClipboard(text, `Copied question #${idx + 1}`);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }
  };

  const handleCopyTopFive = async () => {
    const message = formatQuestionsForCopy(analysis.projectName, topFive, 5);
    const ok = await copyToClipboard(message, "Top 5 questions copied for email/Slack/WhatsApp");
    if (ok) {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2200);
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQ.trim()) return;
    addCustomQuestion(customQ, customCat, customWhy);
    setCustomQ("");
    setCustomWhy("");
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-royal">
              Step 4 of 5 · Client Questions
            </span>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy sm:text-3xl">
              Top 5 Prioritized Client Questions
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Ranked by risk to budget, timeline, and scope commitment. Copy individually or send all five together — BriefReady never emails clients automatically.
            </p>
          </div>
          {topFive.length > 0 && (
            <button
              type="button"
              onClick={handleCopyTopFive}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-navy px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800"
            >
              {copiedAll ? (
                <>
                  <Check className="h-4 w-4 text-teal-400" />
                  Copied Top 5!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-teal-400" />
                  Copy All Top 5
                </>
              )}
            </button>
          )}
        </div>

        {/* Manual send privacy reminder */}
        <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <Lock className="h-4 w-4 shrink-0 text-teal-600" />
          <span>
            <strong>You stay in control:</strong> Review or edit each question below, then copy and paste into your preferred channel (email, Slack, or WhatsApp).{" "}
            <strong className="text-navy">Nothing is ever sent automatically.</strong>
          </span>
        </div>

        {/* Top 5 List */}
        <div className="mt-6 space-y-3.5">
          {topFive.length > 0 ? (
            topFive.map((q, idx) => {
              const isEditing = editingId === q.id;
              const isCopied = copiedId === q.id;
              const originStyle =
                q.statusOrigin === "conflict"
                  ? "bg-rose-50 text-rose-700 ring-rose-200"
                  : q.statusOrigin === "missing"
                  ? "bg-slate-100 text-slate-700 ring-slate-300"
                  : q.statusOrigin === "custom"
                  ? "bg-blue-50 text-royal ring-blue-200"
                  : "bg-amber-50 text-amber-800 ring-amber-200";

              return (
                <article
                  key={q.id}
                  className={`rounded-2xl border p-5 shadow-xs transition ${
                    q.resolved
                      ? "border-teal-200 bg-teal-50/30"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-navy text-xs font-bold text-teal-400">
                        P{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ring-inset ${originStyle}`}
                          >
                            {q.statusOrigin === "conflict"
                              ? "Conflict"
                              : q.statusOrigin === "missing"
                              ? "Missing"
                              : q.statusOrigin === "custom"
                              ? "Custom"
                              : "Unclear"}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {q.category}
                          </span>
                          {q.addedByUser && <AddedByYouBadge />}
                          {q.resolved && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                              <CheckCircle2 className="h-3 w-3" /> Answered
                            </span>
                          )}
                        </div>

                        {!isEditing ? (
                          <p
                            className={`mt-2 text-[15px] font-semibold leading-snug ${
                              q.resolved ? "text-slate-500 line-through" : "text-navy"
                            }`}
                          >
                            {q.question}
                          </p>
                        ) : (
                          <div className="mt-2 space-y-2">
                            <textarea
                              rows={2}
                              value={draftText}
                              onChange={(e) => setDraftText(e.target.value)}
                              className="w-full rounded-lg border border-royal/40 px-3 py-2 text-sm text-navy focus:border-royal focus:outline-none"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  updateQuestion(q.id, { question: draftText.trim() || q.question });
                                  setEditingId(null);
                                }}
                                className="rounded-lg bg-royal px-3 py-1 text-xs font-semibold text-white"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        <p className="mt-1.5 text-xs text-slate-500">
                          <strong className="text-slate-700">Why it matters:</strong>{" "}
                          {q.whyItMatters}
                        </p>
                      </div>
                    </div>

                    {/* Per-question Copy & actions */}
                    <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-start">
                      <button
                        type="button"
                        onClick={() => updateQuestion(q.id, { resolved: !q.resolved })}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                          q.resolved
                            ? "border-teal-300 bg-teal-50 text-teal-800"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                        title="Toggle answered status"
                      >
                        {q.resolved ? "Answered" : "Mark Answered"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(q.id);
                          setDraftText(q.question);
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-navy"
                        aria-label="Edit question"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyOne(q.id, q.question, idx)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          isCopied
                            ? "bg-teal-600 text-white"
                            : "bg-blue-50 text-royal ring-1 ring-inset ring-blue-200 hover:bg-royal hover:text-white"
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-teal-600" />
              <h2 className="mt-2 text-base font-bold text-navy">
                No open questions remaining
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Every captured requirement is marked Confirmed. You can still add a custom question below.
              </p>
            </div>
          )}
        </div>

        {/* Extra lower-priority questions */}
        {extraQuestions.length > 0 && (
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="text-xs font-semibold text-royal hover:text-royal-600"
            >
              {showAll
                ? "Hide additional follow-up questions"
                : `Show ${extraQuestions.length} additional lower-priority question${
                    extraQuestions.length === 1 ? "" : "s"
                  }`}
            </button>
            {showAll && (
              <div className="mt-3 space-y-2.5">
                {extraQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400">
                          P{idx + 6}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {q.category}
                        </span>
                        {q.addedByUser && <AddedByYouBadge />}
                      </div>
                      <p className="mt-1 text-sm font-medium text-navy">{q.question}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyOne(q.id, q.question, idx + 5)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedId === q.id ? "Copied" : "Copy"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Add Custom Question */}
        <form
          onSubmit={handleAddCustom}
          className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <h2 className="text-sm font-bold text-navy">Add Custom Question</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
            <input
              type="text"
              value={customQ}
              onChange={(e) => setCustomQ(e.target.value)}
              placeholder="Write a question for the client..."
              className="sm:col-span-6 rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-navy focus:border-royal focus:outline-none"
            />
            <select
              value={customCat}
              onChange={(e) => setCustomCat(e.target.value as FindingCategory)}
              className="sm:col-span-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-navy focus:border-royal focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <Plus className="h-4 w-4" />
              Add Question
            </button>
            <input
              type="text"
              value={customWhy}
              onChange={(e) => setCustomWhy(e.target.value)}
              placeholder="Optional rationale (e.g., Impacts QA effort or compliance sign-off)"
              className="sm:col-span-12 rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-700 focus:border-royal focus:outline-none"
            />
          </div>
        </form>

        {/* Next step CTA */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/50 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <SendHorizontal className="mt-0.5 h-4.5 w-4.5 shrink-0 text-royal" />
            <div className="text-xs text-slate-700">
              <p className="font-bold text-navy">Already received the client&apos;s reply?</p>
              <p className="mt-0.5">
                Paste it into Reply & Conflict Check to detect changed budgets, tightened deadlines, and contradictions.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/brief"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Brief
            </Link>
            <Link
              href="/reply"
              className="inline-flex items-center gap-1.5 rounded-xl bg-royal px-4 py-2 text-xs font-semibold text-white hover:bg-royal-600"
            >
              Check Client Reply
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
