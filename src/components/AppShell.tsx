"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  Check,
  FileCheck2,
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  Lock,
  MessageSquareMore,
  PlusCircle,
  Trash2,
} from "lucide-react";
import { useBriefReady } from "@/context/BriefReadyContext";
import { Button, Modal } from "@/components/ui";

const NAV_STEPS = [
  { href: "/input", label: "Request Input", short: "Input", icon: PlusCircle },
  { href: "/analysis", label: "Analysis", short: "Analyze", icon: LayoutDashboard, requiresData: true },
  { href: "/brief", label: "Project Brief", short: "Brief", icon: FileText, requiresData: true },
  { href: "/questions", label: "Questions", short: "Questions", icon: MessageSquareMore, requiresData: true },
  { href: "/reply", label: "Reply & Conflicts", short: "Conflicts", icon: GitCompareArrows, requiresData: true },
];

export function BrandMark({
  dark = false,
  compact = false,
}: {
  dark?: boolean;
  compact?: boolean;
}) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 group shrink-0">
      <div
        className={`flex h-8 w-8 items-center justify-center rounded-[10px] transition ${
          dark
            ? "bg-white/10 text-teal-400 ring-1 ring-inset ring-white/15 group-hover:bg-white/15"
            : "bg-navy text-teal-400 shadow-[0_1px_2px_rgba(11,23,48,0.2)] group-hover:bg-navy-800"
        }`}
      >
        <FileCheck2 className="h-4.5 w-4.5" />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={`text-[14.5px] font-bold tracking-[-0.02em] ${
              dark ? "text-white" : "text-navy"
            }`}
          >
            BriefReady
          </span>
          <span
            className={`mt-0.5 text-[10px] font-medium tracking-[0.06em] uppercase ${
              dark ? "text-slate-400" : "text-slate-400"
            }`}
          >
            Scope Intelligence
          </span>
        </div>
      )}
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { analysis, clearAllData } = useBriefReady();
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const unresolvedConflicts =
    analysis?.conflicts.filter((c) => c.resolution === "unresolved").length ?? 0;

  const activeIdx = NAV_STEPS.findIndex((s) => s.href === pathname);

  const handleConfirmClear = () => {
    clearAllData();
    setConfirmClearOpen(false);
    router.push("/input");
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      {/* Crisp 60px top enterprise bar */}
      <header className="no-print sticky top-0 z-30 border-b border-border-subtle bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[60px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4 min-w-0">
            <BrandMark />
            {analysis && (
              <div className="hidden xl:flex items-center gap-2 border-l border-slate-200 pl-4 min-w-0">
                <span className="truncate text-[13px] font-semibold text-navy max-w-[230px]">
                  {analysis.projectName}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10.5px] font-semibold text-teal-700 ring-1 ring-inset ring-teal-200/80">
                  <Lock className="h-2.5 w-2.5" />
                  Session
                </span>
              </div>
            )}
          </div>

          {/* Centered workflow pill stepper */}
          <nav
            className="hidden md:flex items-center gap-0.5 rounded-xl bg-surface-muted p-1 ring-1 ring-inset ring-slate-200/70"
            aria-label="Workflow navigation"
          >
            {NAV_STEPS.map((step, idx) => {
              const isActive = pathname === step.href;
              const isCompleted = Boolean(analysis && activeIdx > idx);
              const disabled = step.requiresData && !analysis;
              const Icon = step.icon;
              return (
                <Link
                  key={step.href}
                  href={step.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition-all duration-150 ${
                    isActive
                      ? "bg-navy text-white shadow-[0_1px_2px_rgba(11,23,48,0.18)]"
                      : disabled
                      ? "text-slate-400 hover:bg-white/60 hover:text-slate-600"
                      : "text-slate-600 hover:bg-white hover:text-navy"
                  }`}
                >
                  <span
                    className={`hidden lg:inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                      isActive
                        ? "bg-teal-400/20 text-teal-300"
                        : isCompleted
                        ? "bg-teal-100 text-teal-700"
                        : "bg-slate-200/80 text-slate-500"
                    }`}
                  >
                    {isCompleted && !isActive ? (
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <Icon className="h-3.5 w-3.5 lg:hidden" />
                  <span>{step.label}</span>
                  {step.href === "/reply" && unresolvedConflicts > 0 && (
                    <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
                      {unresolvedConflicts}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right controls */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/app"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-navy transition hover:bg-slate-50"
            >
              <Building2 className="h-3.5 w-3.5 text-royal" />
              Workspace
            </Link>
            {analysis && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmClearOpen(true)}
                iconLeft={<Trash2 className="h-3.5 w-3.5" />}
                className="text-slate-500 hover:bg-rose-50 hover:text-rose-700"
              >
                <span className="hidden sm:inline">Clear</span>
              </Button>
            )}
          </div>
        </div>

        {/* Mobile scrollable tab strip */}
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50/80 px-3 py-2">
          {NAV_STEPS.map((step) => {
            const isActive = pathname === step.href;
            const Icon = step.icon;
            return (
              <Link
                key={step.href}
                href={step.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? "bg-navy text-white"
                    : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {step.short}
                {step.href === "/reply" && unresolvedConflicts > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unresolvedConflicts}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <Modal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Clear all session data?"
        subtitle="Nothing is stored on any server in standalone mode."
        maxWidth="max-w-md"
      >
        <p className="text-sm leading-relaxed text-slate-600">
          This permanently removes the client message, extracted findings, project brief,
          questions, and conflict checks from this browser tab.
        </p>
        <div className="mt-6 flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setConfirmClearOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" onClick={handleConfirmClear}>
            Yes, Clear Everything
          </Button>
        </div>
      </Modal>
    </div>
  );
}
