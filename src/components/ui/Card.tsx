import React from "react";

export function Card({
  className = "",
  hoverable = false,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { hoverable?: boolean }) {
  return (
    <div
      {...rest}
      className={`rounded-[14px] border border-border-subtle bg-white shadow-[0_1px_2px_rgba(11,23,48,0.03)] ${
        hoverable
          ? "transition-all duration-150 hover:border-slate-300/90 hover:shadow-[0_6px_18px_-6px_rgba(11,23,48,0.08)]"
          : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = "",
  children,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 ${className}`}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className = "",
  children,
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={`text-sm font-semibold tracking-[-0.01em] text-navy ${className}`}
    >
      {children}
    </h2>
  );
}

export function CardContent({
  className = "",
  children,
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}
