"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FileSearch, Sparkles } from "lucide-react";
import { SAMPLE_REQUESTS } from "@/lib/sample-requests";
import { useBriefReady } from "@/context/BriefReadyContext";

export function EmptyStateGate({
  screenTitle,
  redirectAfterSample = "/analysis",
}: {
  screenTitle: string;
  redirectAfterSample?: string;
}) {
  const router = useRouter();
  const { runAnalysis, isAnalyzing } = useBriefReady();

  const loadQuickSample = async (id: string) => {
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
      router.push(redirectAfterSample);
    } catch {
      // Error toast is already surfaced by BriefReadyContext
    }
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-2xl items-center justify-center px-4 py-12">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-royal">
          <FileSearch className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-navy">
          No client request analyzed yet
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          To view <span className="font-semibold text-navy">{screenTitle}</span>, paste a client
          message first or load one of the ready-to-explore sample requests below.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/input"
            className="inline-flex items-center gap-2 rounded-xl bg-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800"
          >
            Paste Client Request
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-7 border-t border-slate-100 pt-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Or jump in with a sample
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SAMPLE_REQUESTS.slice(0, 2).map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={isAnalyzing}
                onClick={() => loadQuickSample(s.id)}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-left transition hover:border-royal/40 hover:bg-blue-50/40 disabled:opacity-60"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-navy">{s.title}</p>
                  <p className="truncate text-[11px] text-slate-500">{s.tag}</p>
                </div>
                <Sparkles className="h-4 w-4 shrink-0 text-royal" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
