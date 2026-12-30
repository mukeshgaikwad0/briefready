"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Quote, Languages } from "lucide-react";
import { EvidenceQuote, Finding, FindingStatus } from "@/types/briefready";

interface HighlightSpan {
  start: number;
  end: number;
  quote: EvidenceQuote;
  findingId: string;
  status: FindingStatus;
  title: string;
}

interface SourceHighlighterProps {
  text: string;
  sourceType: "original" | "reply";
  findings: Finding[];
  activeQuoteId: string | null;
  activeFindingId: string | null;
  detectedLanguage?: "en" | "hinglish";
  onSelectQuote: (quoteId: string, findingId: string) => void;
}

export function SourceHighlighter({
  text,
  sourceType,
  findings,
  activeQuoteId,
  activeFindingId,
  detectedLanguage,
  onSelectQuote,
}: SourceHighlighterProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const spans = useMemo<HighlightSpan[]>(() => {
    const raw: HighlightSpan[] = [];
    for (const f of findings) {
      for (const q of f.evidence) {
        if (q.source !== sourceType) continue;
        if (q.start < 0 || q.end <= q.start || q.end > text.length) continue;
        raw.push({
          start: q.start,
          end: q.end,
          quote: q,
          findingId: f.id,
          status: f.status,
          title: f.title,
        });
      }
    }
    // Sort by start offset, prefer longer spans first if tie
    raw.sort((a, b) => a.start - b.start || b.end - a.end);

    // Deduplicate overlapping spans, always prioritizing the active quote if it overlaps
    const nonOverlapping: HighlightSpan[] = [];
    const prioritized = [...raw].sort((a, b) => {
      const aActive = a.quote.id === activeQuoteId ? 1 : 0;
      const bActive = b.quote.id === activeQuoteId ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return a.start - b.start || b.end - a.end;
    });

    for (const span of prioritized) {
      const overlaps = nonOverlapping.some(
        (existing) => !(span.end <= existing.start || span.start >= existing.end)
      );
      if (!overlaps) nonOverlapping.push(span);
    }
    nonOverlapping.sort((a, b) => a.start - b.start);
    return nonOverlapping;
  }, [findings, sourceType, text, activeQuoteId]);

  useEffect(() => {
    if (!activeQuoteId || !containerRef.current) return;
    const el = containerRef.current.querySelector<HTMLElement>(
      `[data-quote-id="${activeQuoteId}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeQuoteId]);

  const activeSpan = useMemo(() => {
    if (activeQuoteId) {
      return spans.find((s) => s.quote.id === activeQuoteId) || null;
    }
    if (activeFindingId) {
      return spans.find((s) => s.findingId === activeFindingId) || null;
    }
    return null;
  }, [spans, activeQuoteId, activeFindingId]);

  const segments = useMemo(() => {
    const out: React.ReactNode[] = [];
    let cursor = 0;

    spans.forEach((span, idx) => {
      if (span.start > cursor) {
        out.push(
          <span key={`txt-${idx}-${cursor}`}>{text.slice(cursor, span.start)}</span>
        );
      }
      const isSelected =
        span.quote.id === activeQuoteId ||
        (!activeQuoteId && span.findingId === activeFindingId);

      const baseColors =
        span.status === "confirmed"
          ? isSelected
            ? "bg-teal-200 text-navy ring-2 ring-royal font-medium"
            : "bg-teal-100/80 text-slate-900 hover:bg-teal-200/90 border-b-2 border-teal-500"
          : span.status === "unclear"
          ? isSelected
            ? "bg-amber-200 text-navy ring-2 ring-royal font-medium"
            : "bg-amber-100/90 text-slate-900 hover:bg-amber-200/90 border-b-2 border-amber-500"
          : isSelected
          ? "bg-blue-200 text-navy ring-2 ring-royal font-medium"
          : "bg-blue-100/80 text-slate-900 hover:bg-blue-200/80 border-b-2 border-royal";

      out.push(
        <mark
          key={span.quote.id}
          data-quote-id={span.quote.id}
          role="button"
          tabIndex={0}
          onClick={() => onSelectQuote(span.quote.id, span.findingId)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectQuote(span.quote.id, span.findingId);
            }
          }}
          title={`${span.title} (${span.status.toUpperCase()}) — click to focus finding`}
          className={`cursor-pointer rounded-[4px] px-0.5 py-[1px] transition-colors ${baseColors} ${
            isSelected ? "quote-active" : ""
          }`}
        >
          {text.slice(span.start, span.end)}
        </mark>
      );
      cursor = span.end;
    });

    if (cursor < text.length) {
      out.push(<span key={`txt-end-${cursor}`}>{text.slice(cursor)}</span>);
    }
    return out;
  }, [spans, text, activeQuoteId, activeFindingId, onSelectQuote]);

  return (
    <div className="flex h-full flex-col">
      {/* Legend header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-xs bg-teal-400" />
            Confirmed quote
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" />
            Unclear quote
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-500">
            {spans.length} linked highlight{spans.length === 1 ? "" : "s"}
          </span>
        </div>
        {detectedLanguage === "hinglish" && sourceType === "original" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
            <Languages className="h-3 w-3" />
            Verbatim Hinglish source
          </span>
        )}
      </div>

      {/* Original message body */}
      <div
        ref={containerRef}
        className="pane-scroll flex-1 overflow-y-auto px-5 py-5 text-[14.5px] leading-[1.8] text-slate-800 whitespace-pre-wrap selection:bg-blue-100"
      >
        {segments}
      </div>

      {/* Active quote inspector bar */}
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
        {activeSpan ? (
          <div className="flex items-start gap-2.5">
            <Quote className="mt-0.5 h-4 w-4 shrink-0 text-royal" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-navy">
                  Linked to: {activeSpan.title}
                </span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">
                  chars {activeSpan.start}–{activeSpan.end}
                </span>
              </div>
              {activeSpan.quote.isNonEnglish && activeSpan.quote.englishGloss && (
                <p className="mt-1 text-xs text-violet-700">
                  <span className="font-semibold">English meaning:</span>{" "}
                  {activeSpan.quote.englishGloss}
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Click any highlighted phrase above — or any source quote card on the right — to trace exact evidence between the original message and the brief.
          </p>
        )}
      </div>
    </div>
  );
}
