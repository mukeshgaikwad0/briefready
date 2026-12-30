"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BrandMark } from "@/components/AppShell";

interface PortalMeta {
  organizationName: string;
  slug: string;
  portalTitle: string;
  portalSubtitle: string;
}

interface ConfirmationData {
  confirmationCode: string;
  organizationName: string;
  projectTitle: string;
  submittedAt: string;
  aiAnalysisTriggered: boolean;
}

export default function PublicRequestPortalPage() {
  const params = useParams<{ orgSlug: string }>();
  const orgSlug = params?.orgSlug ?? "";

  const formStartedAtRef = useRef<number>(Date.now());
  const [meta, setMeta] = useState<PortalMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [expectedDeliverables, setExpectedDeliverables] = useState("");
  const [budgetRange, setBudgetRange] = useState("");
  const [preferredDeadline, setPreferredDeadline] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [runAiAnalysis, setRunAiAnalysis] = useState(true);
  const [honeypot, setHoneypot] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationData | null>(null);

  useEffect(() => {
    if (!orgSlug) return;
    formStartedAtRef.current = Date.now();
    setLoadingMeta(true);
    setMetaError(null);
    fetch(`/api/public/request/${encodeURIComponent(orgSlug)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) {
          setMetaError(
            json?.error?.message || "This project request portal could not be found."
          );
          return;
        }
        setMeta(json.data);
      })
      .catch(() => setMetaError("Unable to load this request portal right now."))
      .finally(() => setLoadingMeta(false));
  }, [orgSlug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/public/request/${encodeURIComponent(orgSlug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          company: company || undefined,
          projectTitle,
          projectDescription,
          expectedDeliverables,
          budgetRange: budgetRange || undefined,
          preferredDeadline,
          consentGiven,
          runAiAnalysis,
          honeypot,
          formStartedAt: formStartedAtRef.current,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        if (json?.error?.details && Array.isArray(json.error.details)) {
          const map: Record<string, string> = {};
          for (const d of json.error.details) {
            if (!map[d.field]) map[d.field] = d.message;
          }
          setFieldErrors(map);
        }
        setSubmitError(
          json?.error?.message || "Could not submit your request. Please check the form."
        );
        return;
      }

      setConfirmation(json.data);
    } catch {
      setSubmitError("Network error while submitting your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="border-b border-slate-200/80 bg-white px-4 sm:px-6">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between">
          <BrandMark />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-semibold text-teal-700 ring-1 ring-inset ring-teal-200">
            <Lock className="h-3 w-3" />
            Secure Intake Portal
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        {loadingMeta ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-14 text-sm text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-royal" />
            Loading request portal...
          </div>
        ) : metaError || !meta ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <AlertTriangle className="mx-auto h-9 w-9 text-amber-500" />
            <h1 className="mt-3 text-xl font-bold text-navy">Portal Unavailable</h1>
            <p className="mt-2 text-sm text-slate-600">
              {metaError || "This organization request URL is not available."}
            </p>
          </div>
        ) : confirmation ? (
          <div className="rounded-2xl border border-teal-200 bg-white p-8 sm:p-10 text-center shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-2xl font-bold text-navy">
              Project Request Submitted
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Thank you! Your request for{" "}
              <strong className="text-navy">{confirmation.projectTitle}</strong> has been
              securely delivered to <strong>{confirmation.organizationName}</strong>.
            </p>

            <div className="mx-auto mt-6 max-w-sm rounded-xl border border-slate-200 bg-canvas p-4 text-left text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Reference Code</span>
                <span className="font-mono font-bold text-navy">
                  {confirmation.confirmationCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Submitted At</span>
                <span className="font-medium text-slate-700">
                  {new Date(confirmation.submittedAt).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Initial Scope Check</span>
                <span className="font-semibold text-teal-700">
                  {confirmation.aiAnalysisTriggered ? "Prepared for team review" : "Manual review"}
                </span>
              </div>
            </div>

            <p className="mt-6 text-xs text-slate-500">
              The team will review your original message and follow up directly by email.
              Please save your reference code for your records.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="border-b border-slate-100 pb-5">
              <span className="text-xs font-bold uppercase tracking-wider text-royal">
                {meta.organizationName}
              </span>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy">
                {meta.portalTitle}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">{meta.portalSubtitle}</p>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              {/* Hidden honeypot anti-spam trap */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="website_url">Leave blank</label>
                <input
                  id="website_url"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className="block text-xs font-semibold text-slate-600">
                    Your Name *
                  </label>
                  <input
                    id="name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-canvas/40 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                  />
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.name}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="email" className="block text-xs font-semibold text-slate-600">
                    Work Email *
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@company.com"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-canvas/40 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.email}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="company" className="block text-xs font-semibold text-slate-600">
                    Company Name <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="company"
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Acme Corp"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-canvas/40 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="projectTitle"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Project Title *
                  </label>
                  <input
                    id="projectTitle"
                    type="text"
                    required
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="Customer Onboarding Redesign"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-canvas/40 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                  />
                  {fieldErrors.projectTitle && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {fieldErrors.projectTitle}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="projectDescription"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Project Description *
                </label>
                <textarea
                  id="projectDescription"
                  required
                  rows={5}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  placeholder="Describe what you're building, who it's for, and any important context or constraints..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-canvas/40 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                />
                {fieldErrors.projectDescription && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {fieldErrors.projectDescription}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="expectedDeliverables"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Expected Deliverables *
                </label>
                <textarea
                  id="expectedDeliverables"
                  required
                  rows={3}
                  value={expectedDeliverables}
                  onChange={(e) => setExpectedDeliverables(e.target.value)}
                  placeholder="e.g., Responsive web app, admin dashboard, Google SSO integration, CSV exports..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-canvas/40 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                />
                {fieldErrors.expectedDeliverables && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {fieldErrors.expectedDeliverables}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="preferredDeadline"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Preferred Deadline *
                  </label>
                  <input
                    id="preferredDeadline"
                    type="text"
                    required
                    value={preferredDeadline}
                    onChange={(e) => setPreferredDeadline(e.target.value)}
                    placeholder="e.g., June 30, 2027 or Flexible"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-canvas/40 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                  />
                  {fieldErrors.preferredDeadline && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {fieldErrors.preferredDeadline}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="budgetRange"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Budget Range <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="budgetRange"
                    type="text"
                    value={budgetRange}
                    onChange={(e) => setBudgetRange(e.target.value)}
                    placeholder="e.g., $15k–$25k or Not finalized"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-canvas/40 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-royal/15"
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={runAiAnalysis}
                    onChange={(e) => setRunAiAnalysis(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-royal"
                  />
                  <span className="flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-royal" />
                    Allow initial AI scope extraction so {meta.organizationName} can prepare clarifying questions faster.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-royal"
                  />
                  <span>
                    <strong className="text-navy">Submission Consent:</strong> I confirm I have
                    omitted passwords, API keys, or payment card details and consent to sharing
                    this request with {meta.organizationName}.
                  </span>
                </label>
                {fieldErrors.consentGiven && (
                  <p className="text-xs font-semibold text-rose-600">
                    {fieldErrors.consentGiven}
                  </p>
                )}
              </div>

              {submitError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4 text-teal-600" />
                  Protected against spam & duplicate submissions
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-navy px-6 py-3 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 text-teal-400" />
                      Submit Project Request
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
