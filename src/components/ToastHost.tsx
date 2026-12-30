"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { useBriefReady } from "@/context/BriefReadyContext";

export function ToastHost() {
  const { toasts, dismissToast } = useBriefReady();
  if (toasts.length === 0) return null;

  return (
    <div
      className="no-print pointer-events-none fixed bottom-5 right-5 z-50 flex flex-col gap-2 sm:max-w-sm"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const icon =
          t.kind === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
          ) : t.kind === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          ) : t.kind === "warning" ? (
            <TriangleAlert className="h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-royal" />
          );

        return (
          <div
            key={t.id}
            className="animate-modal-in pointer-events-auto flex items-start gap-2.5 rounded-xl border border-slate-200/90 bg-white px-3.5 py-3 shadow-elevated"
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-navy">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500">
                  {t.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded-md p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
