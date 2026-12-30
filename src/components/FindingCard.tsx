"use client";

import React, { useState } from "react";
import {
  Check,
  Edit3,
  Languages,
  MessageSquareMore,
  Quote,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { Finding, FindingCategory, FindingStatus } from "@/types/briefready";
import { AddedByYouBadge, StatusBadge, UpdatedBadge } from "./StatusBadge";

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

interface FindingCardProps {
  finding: Finding;
  isActive: boolean;
  activeQuoteId: string | null;
  onSelectQuote: (quoteId: string, findingId: string, source: "original" | "reply") => void;
  onUpdate: (
    id: string,
    patch: Partial<Pick<Finding, "title" | "detail" | "category" | "status" | "linkedQuestion">>
  ) => void;
  onDelete: (id: string) => void;
}

export function FindingCard({
  finding,
  isActive,
  activeQuoteId,
  onSelectQuote,
  onUpdate,
  onDelete,
}: FindingCardProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(finding.title);
  const [detail, setDetail] = useState(finding.detail);
  const [category, setCategory] = useState<FindingCategory>(finding.category);
  const [status, setStatus] = useState<FindingStatus>(finding.status);
  const [linkedQuestion, setLinkedQuestion] = useState(finding.linkedQuestion || "");
  const [guardrailError, setGuardrailError] = useState<string | null>(null);

  const hasEvidence = finding.evidence.length > 0;

  const startEdit = () => {
    setTitle(finding.title);
    setDetail(finding.detail);
    setCategory(finding.category);
    setStatus(finding.status);
    setLinkedQuestion(finding.linkedQuestion || "");
    setGuardrailError(null);
    setEditing(true);
  };

  const saveEdit = () => {
    if (!title.trim() || !detail.trim()) {
      setGuardrailError("Title and description cannot be empty.");
      return;
    }
    if (status === "confirmed" && !hasEvidence) {
      setGuardrailError(
        "Evidence guardrail: Unsupported findings without a source quote cannot be marked Confirmed. Keep it as Unclear or Missing until the client confirms."
      );
      return;
    }
    onUpdate(finding.id, {
      title: title.trim(),
      detail: detail.trim(),
      category,
      status,
      linkedQuestion: linkedQuestion.trim() || undefined,
    });
    setEditing(false);
    setGuardrailError(null);
  };

  const handleQuickStatusChange = (nextStatus: FindingStatus) => {
    if (nextStatus === "confirmed" && !hasEvidence) {
      setGuardrailError(
        "Cannot mark Confirmed without supporting source quote in the original message."
      );
      return;
    }
    setGuardrailError(null);
    onUpdate(finding.id, { status: nextStatus });
  };

  const borderClass = isActive
    ? "border-royal ring-2 ring-royal/15 bg-white shadow-sm"
    : finding.status === "confirmed"
    ? "border-slate-200 hover:border-teal-300 bg-white"
    : finding.status === "unclear"
    ? "border-slate-200 hover:border-amber-300 bg-white"
    : "border-slate-200 border-dashed hover:border-slate-400 bg-slate-50/40";

  return (
    <article
      id={`finding-${finding.id}`}
      className={`rounded-xl border p-4 transition ${borderClass}`}
    >
      {!editing ? (
        <>
          {/* Header row */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={finding.status} />
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {finding.category}
              </span>
              {finding.addedByUser && <AddedByYouBadge />}
              {finding.updatedFromReply && <UpdatedBadge />}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={startEdit}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy"
                title="Edit finding or label"
                aria-label="Edit finding"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(finding.id)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                title="Remove finding"
                aria-label="Remove finding"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <h3 className="mt-2.5 text-[15px] font-semibold text-navy leading-snug">
            {finding.title}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            {finding.detail}
          </p>

          {/* Evidence quotes */}
          <div className="mt-3 space-y-2">
            {finding.evidence.length > 0 ? (
              finding.evidence.map((q) => {
                const quoteActive = activeQuoteId === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onSelectQuote(q.id, finding.id, q.source)}
                    className={`group w-full rounded-lg border px-3 py-2 text-left transition ${
                      quoteActive
                        ? "border-royal bg-blue-50/70 ring-1 ring-royal/30"
                        : "border-slate-200 bg-slate-50/80 hover:border-royal/60 hover:bg-blue-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Quote className="h-3 w-3 text-royal" />
                        {q.source === "reply" ? "Client reply quote" : "Source quote"}
                        {q.isNonEnglish && (
                          <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] text-violet-700">
                            <Languages className="h-2.5 w-2.5" />
                            Original Hinglish
                          </span>
                        )}
                      </span>
                      <span className="text-royal opacity-80 group-hover:opacity-100">
                        {quoteActive ? "Highlighted ←" : "Highlight in text"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs italic leading-relaxed text-slate-700">
                      “{q.text}”
                    </p>
                    {q.isNonEnglish && q.englishGloss && (
                      <p className="mt-1 text-[11px] text-violet-700">
                        EN: {q.englishGloss}
                      </p>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                No supporting quote found in message — safeguarded from being marked Confirmed.
              </div>
            )}
          </div>

          {/* Linked client question */}
          {finding.linkedQuestion && finding.status !== "confirmed" && (
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50/70 px-3 py-2 text-xs text-amber-900 ring-1 ring-inset ring-amber-200/70">
              <MessageSquareMore className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <div>
                <span className="font-semibold">Suggested question:</span>{" "}
                {finding.linkedQuestion}
              </div>
            </div>
          )}

          {/* Quick label switcher */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <span className="text-[11px] font-medium text-slate-500">Set status:</span>
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
              {(["confirmed", "unclear", "missing"] as FindingStatus[]).map((st) => {
                const active = finding.status === st;
                const locked = st === "confirmed" && !hasEvidence;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleQuickStatusChange(st)}
                    title={
                      locked
                        ? "Requires a verified source quote in the original message"
                        : `Mark as ${st}`
                    }
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold capitalize transition ${
                      active
                        ? "bg-white text-navy shadow-xs"
                        : locked
                        ? "text-slate-400 cursor-not-allowed"
                        : "text-slate-600 hover:text-navy"
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          {guardrailError && (
            <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
              {guardrailError}
            </p>
          )}
        </>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-royal">
              Edit Finding
            </span>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setGuardrailError(null);
              }}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Cancel edit"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-navy focus:border-royal focus:outline-none focus:ring-2 focus:ring-royal/15"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Summary Detail
            </label>
            <textarea
              rows={3}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-navy focus:border-royal focus:outline-none focus:ring-2 focus:ring-royal/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FindingCategory)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-navy focus:border-royal focus:outline-none focus:ring-2 focus:ring-royal/15"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Evidence Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FindingStatus)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-navy focus:border-royal focus:outline-none focus:ring-2 focus:ring-royal/15"
              >
                <option value="confirmed" disabled={!hasEvidence}>
                  Confirmed {!hasEvidence ? "(requires quote)" : ""}
                </option>
                <option value="unclear">Unclear</option>
                <option value="missing">Missing</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Linked Client Question (optional)
            </label>
            <input
              type="text"
              value={linkedQuestion}
              onChange={(e) => setLinkedQuestion(e.target.value)}
              placeholder="What should we ask the client to confirm?"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-navy focus:border-royal focus:outline-none focus:ring-2 focus:ring-royal/15"
            />
          </div>

          {guardrailError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
              {guardrailError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setGuardrailError(null);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveEdit}
              className="inline-flex items-center gap-1 rounded-lg bg-royal px-3 py-1.5 text-xs font-semibold text-white hover:bg-royal-600"
            >
              <Check className="h-3.5 w-3.5" />
              Save Changes
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
