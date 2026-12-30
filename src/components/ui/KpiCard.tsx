import React from "react";

export function KpiCard({
  label,
  value,
  sublabel,
  icon,
  tone = "bg-slate-100 text-slate-700",
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="rounded-[14px] border border-border-subtle bg-white p-4 shadow-[0_1px_2px_rgba(11,23,48,0.03)] transition-all duration-150 hover:border-slate-300/80">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11.5px] font-medium text-slate-500">{label}</span>
        {icon && (
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tone}`}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="tabular-nums mt-2 text-[26px] font-bold leading-none tracking-[-0.03em] text-navy">
        {value}
      </p>
      {sublabel && (
        <p className="mt-1.5 text-[11px] font-medium text-slate-400">{sublabel}</p>
      )}
    </div>
  );
}
