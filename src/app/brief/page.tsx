"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Square,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyStateGate } from "@/components/EmptyStateGate";
import { AddedByYouBadge, HinglishBadge, RulesOnlyBadge } from "@/components/StatusBadge";
import { useBriefReady } from "@/context/BriefReadyContext";
import { buildProjectBriefMarkdown } from "@/lib/brief";

export default function ProjectBriefPage() {
  const {
    analysis,
    hydrated,
    updateProjectName,
    updateBriefSection,
    regenerateBrief,
    toggleChecklistItem,
    addChecklistItem,
    deleteChecklistItem,
    copyToClipboard,
    notify,
  } = useBriefReady();

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftContent, setDraftContent] = useState("");
  const [newCheckText, setNewCheckText] = useState("");
  const [copiedAll, setCopiedAll] = useState(false);

  const stats = useMemo(() => {
    if (!analysis) return { confirmed: 0, excluded: 0, tbcSections: 0, doneChecks: 0, totalChecks: 0 };
    return {
      confirmed: analysis.findings.filter((f) => f.status === "confirmed").length,
      excluded: analysis.findings.filter((f) => f.status !== "confirmed").length,
      tbcSections: analysis.briefSections.filter((s) => s.isTbc && s.key !== "openItems").length,
      doneChecks: analysis.checklist.filter((c) => c.checked).length,
      totalChecks: analysis.checklist.length,
    };
  }, [analysis]);

  if (!hydrated) {
    return (
      <AppShell>
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-500">
          Loading brief...
        </div>
      </AppShell>
    );
  }

  if (!analysis) {
    return (
      <AppShell>
        <EmptyStateGate screenTitle="Project Brief" redirectAfterSample="/brief" />
      </AppShell>
    );
  }

  const handleCopyMarkdown = async () => {
    const md = buildProjectBriefMarkdown(analysis);
    const ok = await copyToClipboard(md, "Project brief copied as Markdown");
    if (ok) {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    }
  };

  const handleDownloadMarkdown = () => {
    const md = buildProjectBriefMarkdown(analysis);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (analysis.projectName || "briefready-scope")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    a.href = url;
    a.download = `${slug || "project-brief"}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify("success", "Markdown file downloaded", `${slug || "project-brief"}.md`);
  };

  const handleAddChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckText.trim()) return;
    addChecklistItem(newCheckText);
    setNewCheckText("");
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
        {/* Header Bar */}
        <div className="no-print flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-royal">
                Step 3 of 5 · Project Brief
              </span>
              {analysis.detectedLanguage === "hinglish" && <HinglishBadge />}
              {analysis.engineMode === "rules_only" && <RulesOnlyBadge />}
            </div>
            <input
              type="text"
              value={analysis.projectName}
              onChange={(e) => updateProjectName(e.target.value)}
              aria-label="Project brief title"
              className="mt-1 w-full max-w-xl rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-2xl font-bold tracking-tight text-navy hover:border-slate-300 focus:border-royal focus:bg-white focus:outline-none sm:text-3xl"
            />
            <p className="mt-1 text-sm text-slate-600">
              Built strictly from{" "}
              <strong className="text-teal-700">{stats.confirmed} Confirmed</strong> points.{" "}
              {stats.excluded > 0 && (
                <>
                  <strong>{stats.excluded}</strong> Unclear/Missing item
                  {stats.excluded === 1 ? "" : "s"} are excluded and marked{" "}
                  <strong className="text-navy">To be confirmed</strong>.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={regenerateBrief}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              title="Reset edited sections from current Confirmed findings"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Rebuild
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy transition hover:border-royal/40 hover:bg-blue-50/40"
            >
              <Download className="h-3.5 w-3.5 text-royal" />
              Export .md
            </button>
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800"
            >
              {copiedAll ? (
                <>
                  <Check className="h-3.5 w-3.5 text-teal-400" />
                  Copied Brief!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-teal-400" />
                  Copy Brief
                </>
              )}
            </button>
          </div>
        </div>

        {/* Guardrail Callout */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/60 px-5 py-3.5">
          <div className="flex items-center gap-2.5 text-xs font-medium text-teal-900">
            <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-teal-600" />
            <span>
              <strong>Evidence Rule Active:</strong> Only Confirmed items populate committed
              brief sections. {stats.tbcSections} section
              {stats.tbcSections === 1 ? " is" : "s are"} marked{" "}
              <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-navy ring-1 ring-teal-200">
                To be confirmed
              </code>{" "}
              pending client approval.
            </span>
          </div>
          <Link
            href="/analysis"
            className="no-print text-xs font-semibold text-teal-800 underline hover:text-navy"
          >
            Review source evidence
          </Link>
        </div>

        {/* Main 2-column layout: Editable Brief + Checklist Sidebar */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Brief Sections */}
          <div className="space-y-4 lg:col-span-8">
            {analysis.briefSections.map((section) => {
              const isEditing = editingKey === section.key;
              const isOpenItems = section.key === "openItems";
              return (
                <section
                  key={section.key}
                  className={`rounded-2xl border p-5 shadow-xs transition ${
                    section.isTbc && !isOpenItems
                      ? "border-amber-200/90 bg-amber-50/30"
                      : isOpenItems
                      ? "border-slate-200 border-dashed bg-slate-50/70"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-navy">{section.title}</h2>
                      {section.isTbc && !isOpenItems && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          To be confirmed
                        </span>
                      )}
                      {!section.isTbc && !isOpenItems && (
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                          {section.confirmedCount} Confirmed
                        </span>
                      )}
                      {section.excludedCount > 0 && !isOpenItems && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                          {section.excludedCount} excluded (unconfirmed)
                        </span>
                      )}
                      {section.editedByUser && <AddedByYouBadge />}
                    </div>

                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKey(section.key);
                          setDraftContent(section.content);
                        }}
                        className="no-print inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-navy"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    )}
                  </div>

                  {!isEditing ? (
                    <div
                      className={`mt-3 whitespace-pre-wrap text-sm leading-relaxed ${
                        section.isTbc && !isOpenItems
                          ? "italic font-medium text-amber-800"
                          : "text-slate-700"
                      }`}
                    >
                      {section.content}
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      <textarea
                        rows={Math.max(4, draftContent.split("\n").length + 1)}
                        value={draftContent}
                        onChange={(e) => setDraftContent(e.target.value)}
                        className="w-full rounded-xl border border-royal/40 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-navy focus:border-royal focus:outline-none focus:ring-2 focus:ring-royal/15"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingKey(null)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateBriefSection(section.key, draftContent);
                            setEditingKey(null);
                            notify("success", `${section.title} saved`);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-royal px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-royal-600"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save Section
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

            {/* Bottom nav */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link
                href="/analysis"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Analysis
              </Link>
              <Link
                href="/questions"
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-5 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Next: Client Questions
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Right Sidebar: Scope Readiness Checklist */}
          <aside className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:sticky lg:top-[84px]">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-navy">Scope Readiness Checklist</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {stats.doneChecks}/{stats.totalChecks}
                </span>
              </div>

              {/* Progress bar */}
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-teal-500 transition-all duration-300"
                  style={{
                    width: `${
                      stats.totalChecks > 0
                        ? Math.round((stats.doneChecks / stats.totalChecks) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>

              <ul className="mt-4 space-y-2 max-h-[420px] overflow-y-auto pane-scroll pr-1">
                {analysis.checklist.map((item) => (
                  <li
                    key={item.id}
                    className={`group flex items-start gap-2.5 rounded-xl border p-2.5 transition ${
                      item.checked
                        ? "border-teal-200/70 bg-teal-50/40"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleChecklistItem(item.id)}
                      className="mt-0.5 shrink-0 text-slate-400 hover:text-teal-600"
                      aria-label={item.checked ? "Uncheck item" : "Check item"}
                    >
                      {item.checked ? (
                        <CheckSquare className="h-4.5 w-4.5 text-teal-600" />
                      ) : (
                        <Square className="h-4.5 w-4.5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs leading-snug ${
                          item.checked ? "line-through text-slate-400" : "text-slate-800 font-medium"
                        }`}
                      >
                        {item.text}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-medium text-slate-400">
                          {item.category}
                        </span>
                        {item.addedByUser && <AddedByYouBadge />}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteChecklistItem(item.id)}
                      className="no-print opacity-0 group-hover:opacity-100 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                      aria-label="Delete checklist item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleAddChecklist} className="no-print mt-4 flex gap-2">
                <input
                  type="text"
                  value={newCheckText}
                  onChange={(e) => setNewCheckText(e.target.value)}
                  placeholder="Add checklist item..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-navy focus:border-royal focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white hover:bg-navy-800"
                  aria-label="Add checklist item"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>

              <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                <span>
                  Exports happen locally in your browser. Share the brief manually once
                  you have verified every TBC item.
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
