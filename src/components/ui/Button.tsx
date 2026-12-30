"use client";

import React from "react";
import { Loader2 } from "lucide-react";

type ButtonVariant =
  | "primary"
  | "secondary"
  | "accent"
  | "royal"
  | "ghost"
  | "danger";

type ButtonSize = "xs" | "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-navy text-white hover:bg-navy-800 shadow-[0_1px_2px_rgba(11,23,48,0.18)] border border-transparent",
  secondary:
    "bg-white text-navy hover:bg-slate-50 border border-slate-200/90 shadow-[0_1px_2px_rgba(11,23,48,0.04)]",
  accent:
    "bg-teal-600 text-white hover:bg-teal-700 border border-transparent shadow-[0_1px_2px_rgba(13,148,136,0.2)]",
  royal:
    "bg-royal text-white hover:bg-royal-600 border border-transparent shadow-[0_1px_2px_rgba(37,99,235,0.22)]",
  ghost:
    "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-navy border border-transparent",
  danger:
    "bg-rose-600 text-white hover:bg-rose-700 border border-transparent",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-[11px] gap-1 rounded-md",
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-9.5 px-4 text-xs font-semibold gap-1.5 rounded-lg",
  lg: "h-11 px-5 text-sm gap-2 rounded-xl",
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  iconLeft,
  iconRight,
  disabled,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center font-semibold tracking-[-0.005em] transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : iconLeft}
      {children}
      {!loading && iconRight}
    </button>
  );
}
