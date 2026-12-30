"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  Languages,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SAMPLE_REQUESTS } from "@/lib/sample-requests";
import { detectHinglish, detectSensitiveData } from "@/lib/analyzer";
import { AnalysisEngineMode, RequestInputSchema } from "@/types/briefready";
import { useBriefReady } from "@/context/BriefReadyContext";

export default function RequestInputPage() {
  const router = useRouter();
  const { runAnalysis, isAnalyzing, notify } = useBriefReady();

  const [projectName, setProjectName] = useState("");
  const [clientText, setClientText] = useState("");
  const [sampleId, setSampleId] = useState<string | undefined>(undefined);
  const [consentGiven, setConsentGiven] = useState(false);
  const [engineMode, setEngineMode] = useState<AnalysisEngineMode>("smart");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loadingStage, setLoadingStage] = useState<string>("");

  const hinglishCheck = useMemo(() => detectHinglish(clientText), [clientText]);
  const sensitiveWarnings = useMemo(() => detectSensitiveData(clientText), [clientText]);
  const wordCount = useMemo(
    () => (clientText.trim() ? clientText.trim().split(/\s+/).length : 0),
    [clientText]
  );

  const loadSample = (id: string) => {
    const sample = SAMPLE_REQUESTS.find((s) => s.id === id);
    if (!sample) return;
    setProjectName(sample.projectName);
    setClientText(sample.text);
    setSampleId(sample.id);
    setErrors({});
    setSubmitError(null);
    notify("info", `Loaded sample: ${sample.title}`, "Review consent below, then click Analyze.");
  };

  const handleClearForm = () => {
    setProjectName("");
    setClientText("");
    setSampleId(undefined);
    setConsentGiven(false);
    setErrors({});
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setSubmitError(null);

    const parsed = RequestInputSchema.safeParse({
      projectName,
      clientText,
      consentGiven,
      engineMode,
    });

    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || "form");
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      notify("error", "Please review the highlighted fields");
      return;
    }

    try {
      setLoadingStage("Sending request to /api/analyze for validation...");
      const t1 = setTimeout(
        () => setLoadingStage("Extracting requirements & verifying verbatim source quotes..."),
        450
      );

      await runAnalysis({
        projectName: parsed.data.projectName,
        clientText: parsed.data.clientText,
        engineMode: parsed.data.engineMode,
        consentGiven: parsed.data.consentGiven,
        sampleId,
        allowFallback: true,
      });

      clearTimeout(t1);
      router.push("/analysis");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Analysis encountered an unexpected error. You can retry with Rules-Only Fallback mode.";
      setSubmitError(message);
    } finally {
      setLoadingStage("");
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-royal">
              Step 1 of 5 · Request Input
            </span>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy sm:text-3xl">
              Paste a client request to analyze
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Drop in an email, Slack message, meeting note, or Hinglish WhatsApp brief.
              BriefReady keeps the original text verbatim and ties every finding back to exact quotes.
            </p>
          </div>
          {clientText && (
            <button
              type="button"
              onClick={handleClearForm}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Form
            </button>
          )}
        </div>

        {/* Main grid */}
        <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Form */}
          <form onSubmit={handleSubmit} className="space-y-5 lg:col-span-8">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="projectName"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Project Name (optional)
                  </label>
                  <input
                    id="projectName"
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g., Northstar CRM Onboarding Redesign"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-canvas/50 px-3.5 py-2.5 text-sm text-navy placeholder:text-slate-400 focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="clientText"
                      className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
                    >
                      Client Message *
                    </label>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      {hinglishCheck.detected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-200">
                          <Languages className="h-3 w-3" />
                          Hinglish detected → English output + original quotes
                        </span>
                      )}
                      <span>
                        {wordCount} words · {clientText.length} chars
                      </span>
                    </div>
                  </div>

                  <textarea
                    id="clientText"
                    rows={12}
                    value={clientText}
                    onChange={(e) => {
                      setClientText(e.target.value);
                      if (errors.clientText) {
                        setErrors((prev) => ({ ...prev, clientText: "" }));
                      }
                    }}
                    placeholder="Paste the raw client email, WhatsApp thread (English or Hinglish), or discovery call summary here..."
                    className={`mt-1.5 w-full rounded-xl border bg-canvas/40 px-4 py-3 text-sm leading-relaxed text-navy placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 ${
                      errors.clientText
                        ? "border-rose-300 focus:border-rose-500 focus:ring-rose-100"
                        : "border-slate-200 focus:border-royal focus:ring-royal/15"
                    }`}
                  />
                  {errors.clientText && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-rose-600">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {errors.clientText}
                    </p>
                  )}
                </div>
              </div>

              {/* Sensitive data scanner warning */}
              {sensitiveWarnings.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-amber-900">
                        Sensitive information check
                      </p>
                      <ul className="list-disc space-y-0.5 pl-4 text-xs text-amber-800">
                        {sensitiveWarnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Engine Mode Selector */}
              <div className="mt-5 border-t border-slate-100 pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Analysis Engine Mode
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setEngineMode("smart")}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      engineMode === "smart"
                        ? "border-royal bg-blue-50/50 ring-1 ring-royal/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <Sparkles
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        engineMode === "smart" ? "text-royal" : "text-slate-400"
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-navy">
                        Smart Evidence Extraction
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                        Full semantic grouping, Hinglish translation hints, and auto fallback if offline.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEngineMode("rules_only")}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      engineMode === "rules_only"
                        ? "border-navy bg-slate-100 ring-1 ring-navy/15"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <Cpu
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        engineMode === "rules_only" ? "text-navy" : "text-slate-400"
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-navy">
                        Rules-Only Fallback (Strict Local)
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                        Deterministic pattern-matching rules only. Fast, auditable, zero external calls.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Required Consent Checkbox */}
              <div
                className={`mt-5 rounded-xl border p-4 ${
                  errors.consentGiven
                    ? "border-rose-300 bg-rose-50/60"
                    : "border-slate-200 bg-slate-50/80"
                }`}
              >
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => {
                      setConsentGiven(e.target.checked);
                      if (errors.consentGiven) {
                        setErrors((prev) => ({ ...prev, consentGiven: "" }));
                      }
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-royal focus:ring-royal"
                  />
                  <div className="text-xs leading-relaxed text-slate-700">
                    <span className="font-bold text-navy">
                      Processing Consent & Privacy Confirmation:
                    </span>{" "}
                    I have removed confidential credentials, payment info, or unnecessary
                    personal data, and I consent to processing this message inside my
                    local browser session to generate an evidence-backed scope brief.
                    Nothing will be stored on a server or sent to the client automatically.
                  </div>
                </label>
                {errors.consentGiven && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {errors.consentGiven}
                  </p>
                )}
              </div>

              {submitError && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">{submitError}</p>
                    <button
                      type="button"
                      onClick={() => setEngineMode("rules_only")}
                      className="mt-1 underline font-semibold"
                    >
                      Switch to Rules-Only Fallback
                    </button>
                  </div>
                </div>
              )}

              {/* Loading indicator */}
              {isAnalyzing && (
                <div className="mt-4 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-royal">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{loadingStage || "Analyzing client request..."}</span>
                </div>
              )}

              {/* Actions */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Lock className="h-3.5 w-3.5 text-teal-600" />
                  Ephemeral session storage only
                </span>
                <button
                  type="submit"
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-2 rounded-xl bg-navy px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-navy-800 disabled:opacity-60"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing Request...
                    </>
                  ) : (
                    <>
                      Analyze Request
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Right: Sample requests + Privacy notice */}
          <aside className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-navy">Sample Requests</h2>
                <span className="text-[11px] font-medium text-slate-400">
                  Click to populate
                </span>
              </div>
              <div className="mt-3 space-y-2.5">
                {SAMPLE_REQUESTS.map((s) => {
                  const selected = sampleId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => loadSample(s.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? "border-royal bg-blue-50/60 ring-1 ring-royal/15"
                          : "border-slate-200 bg-canvas/50 hover:border-royal/40 hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-navy">{s.title}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            s.language === "hinglish"
                              ? "bg-violet-100 text-violet-700"
                              : "bg-slate-200/80 text-slate-700"
                          }`}
                        >
                          {s.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{s.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-teal-200/80 bg-teal-50/60 p-5">
              <div className="flex items-center gap-2 text-teal-800">
                <ShieldCheck className="h-5 w-5 text-teal-600" />
                <h2 className="text-sm font-bold">Privacy Notice</h2>
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-teal-900/85">
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                  No login, account, or database storage in this MVP.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                  Please remove passwords, API keys, card numbers, or sensitive personal info.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                  Closing this tab or clicking <strong>Clear Data</strong> wipes everything immediately.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                  BriefReady never sends messages or questions directly to your client.
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
