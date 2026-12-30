"use client";

import React from "react";
import {
  AlertTriangle,
  Languages,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { FindingStatus } from "@/types/briefready";

export function StatusBadge({ status }: { status: FindingStatus }) {
  if (status === "confirmed") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-inset ring-teal-200/90">
        <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
        Confirmed
      </span>
    );
  }
  if (status === "unclear") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200/90">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Unclear
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-300/80">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Missing
    </span>
  );
}

export function AddedByYouBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-royal ring-1 ring-inset ring-blue-200/80">
      <UserPlus className="h-2.5 w-2.5" />
      Added by you
    </span>
  );
}

export function UpdatedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200/80">
      <Sparkles className="h-2.5 w-2.5" />
      Updated from reply
    </span>
  );
}

export function HinglishBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-200/90">
      <Languages className="h-3 w-3" />
      Hinglish → EN
    </span>
  );
}

export function RulesOnlyBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-300/80">
      <ShieldAlert className="h-3 w-3 text-slate-500" />
      Rules-Only
    </span>
  );
}

export function ConflictBadge({
  severity = "high",
}: {
  severity?: "high" | "medium" | "low";
}) {
  const styles =
    severity === "high"
      ? "bg-rose-50 text-rose-700 ring-rose-200"
      : severity === "medium"
      ? "bg-amber-50 text-amber-800 ring-amber-200"
      : "bg-slate-100 text-slate-700 ring-slate-300";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset ${styles}`}
    >
      <AlertTriangle className="h-3 w-3" />
      {severity === "high"
        ? "High Conflict"
        : severity === "medium"
        ? "Scope Conflict"
        : "Minor Conflict"}
    </span>
  );
}
