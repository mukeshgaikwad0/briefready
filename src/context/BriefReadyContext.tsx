"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  AnalysisEngineMode,
  BriefAnalysisState,
  BriefSection,
  ChecklistItem,
  ClientQuestion,
  ConflictResolution,
  EvidenceQuote,
  Finding,
  FindingCategory,
  FindingStatus,
  ToastMessage,
} from "@/types/briefready";
import { buildBriefChecklist, generateDeterministicBrief } from "@/lib/brief";
import { generatePrioritizedQuestions } from "@/lib/questions";
import {
  enforceEvidenceStatus,
  verifyFindingEvidence,
  verifyQuoteInSource,
} from "@/lib/verify";
import type { ApiMeta, ApiResponse } from "@/lib/schema";
import {
  clearSessionAnalysis,
  loadSessionAnalysis,
  saveSessionAnalysis,
} from "@/lib/storage";

interface BriefReadyContextValue {
  analysis: BriefAnalysisState | null;
  hydrated: boolean;
  isAnalyzing: boolean;
  isCheckingReply: boolean;
  analysisError: string | null;
  lastApiMeta: ApiMeta | null;
  activeQuoteId: string | null;
  activeFindingId: string | null;
  toasts: ToastMessage[];
  setActiveQuote: (quoteId: string | null, findingId?: string | null) => void;
  clearAnalysisError: () => void;
  runAnalysis: (params: {
    projectName?: string;
    clientText: string;
    engineMode: AnalysisEngineMode;
    consentGiven?: boolean;
    sampleId?: string;
    allowFallback?: boolean;
  }) => Promise<BriefAnalysisState>;
  updateProjectName: (name: string) => void;
  updateFinding: (id: string, patch: Partial<Pick<Finding, "title" | "detail" | "category" | "status" | "linkedQuestion" | "note">>) => void;
  addUserFinding: (input: {
    title: string;
    detail: string;
    category: FindingCategory;
    status: FindingStatus;
    evidenceSnippet?: string;
    linkedQuestion?: string;
  }) => { ok: boolean; error?: string };
  deleteFinding: (id: string) => void;
  regenerateBrief: () => void;
  updateBriefSection: (key: BriefSection["key"], content: string) => void;
  toggleChecklistItem: (id: string) => void;
  addChecklistItem: (text: string, category?: string) => void;
  deleteChecklistItem: (id: string) => void;
  updateQuestion: (id: string, patch: Partial<Pick<ClientQuestion, "question" | "whyItMatters" | "resolved">>) => void;
  addCustomQuestion: (question: string, category: FindingCategory, whyItMatters: string) => void;
  checkReply: (replyText: string) => Promise<{ ok: boolean; conflictsFound: number; changesFound: number }>;
  resolveConflict: (conflictId: string, resolution: ConflictResolution) => void;
  applyChangeToAnalysis: (changeId: string) => void;
  applyAllChanges: () => void;
  clearAllData: () => void;
  notify: (kind: ToastMessage["kind"], title: string, description?: string) => void;
  dismissToast: (id: string) => void;
  copyToClipboard: (text: string, label?: string) => Promise<boolean>;
}

const BriefReadyContext = createContext<BriefReadyContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function BriefReadyProvider({ children }: { children: React.ReactNode }) {
  const [analysis, setAnalysis] = useState<BriefAnalysisState | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isCheckingReply, setIsCheckingReply] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [lastApiMeta, setLastApiMeta] = useState<ApiMeta | null>(null);
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const saved = loadSessionAnalysis();
    if (saved) setAnalysis(saved);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveSessionAnalysis(analysis);
  }, [analysis, hydrated]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (kind: ToastMessage["kind"], title: string, description?: string) => {
      const id = makeId("toast");
      setToasts((prev) => [...prev.slice(-3), { id, kind, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const setActiveQuote = useCallback((quoteId: string | null, findingId?: string | null) => {
    setActiveQuoteId(quoteId);
    if (findingId !== undefined) {
      setActiveFindingId(findingId);
    }
  }, []);

  const clearAnalysisError = useCallback(() => setAnalysisError(null), []);

  const syncDerived = useCallback((state: BriefAnalysisState): BriefAnalysisState => {
    const briefSections = generateDeterministicBrief(
      state.projectName,
      state.findings,
      state.briefSections
    );
    const mergedQuestions = generatePrioritizedQuestions(
      state.findings,
      state.conflicts,
      state.questions
    );
    return {
      ...state,
      briefSections,
      questions: mergedQuestions,
    };
  }, []);

  const runAnalysis = useCallback(
    async (params: {
      projectName?: string;
      clientText: string;
      engineMode: AnalysisEngineMode;
      consentGiven?: boolean;
      sampleId?: string;
      allowFallback?: boolean;
    }) => {
      setIsAnalyzing(true);
      setAnalysisError(null);
      setActiveQuoteId(null);
      setActiveFindingId(null);

      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectName: params.projectName?.trim() || undefined,
            clientText: params.clientText,
            consentGiven: params.consentGiven ?? true,
            engineMode: params.engineMode,
            sampleId: params.sampleId,
            allowFallback: params.allowFallback ?? true,
          }),
        });

        let payload: ApiResponse<BriefAnalysisState> | null = null;
        try {
          payload = (await response.json()) as ApiResponse<BriefAnalysisState>;
        } catch {
          throw new Error("Server returned an unreadable response. Please retry.");
        }

        if (!response.ok || !payload || !payload.success) {
          const message =
            payload && !payload.success
              ? payload.error.message
              : `Analysis request failed (HTTP ${response.status}).`;
          throw new Error(message);
        }

        const serverData = payload.data;
        // Client-side defense-in-depth: re-verify every quote offset deterministically
        const verifiedFindings = serverData.findings.map(
          (f) => verifyFindingEvidence(f, serverData.originalText, serverData.replyText).finding
        );

        const briefSections = generateDeterministicBrief(
          serverData.projectName,
          verifiedFindings
        );
        const questions = generatePrioritizedQuestions(
          verifiedFindings,
          serverData.conflicts ?? []
        );
        const checklist =
          serverData.checklist && serverData.checklist.length > 0
            ? serverData.checklist
            : buildBriefChecklist(verifiedFindings);

        const finalState: BriefAnalysisState = {
          ...serverData,
          findings: verifiedFindings,
          briefSections,
          questions,
          checklist,
        };

        setLastApiMeta(payload.meta);
        setAnalysis(finalState);

        const engineLabel =
          payload.meta.engineUsed === "gemini"
            ? `Gemini (${payload.meta.model ?? "live"})`
            : payload.meta.fallbackUsed
            ? "rules-only fallback"
            : "rules-only mode";

        notify(
          "success",
          "Analysis complete",
          `Extracted ${finalState.findings.length} evidence-checked findings via ${engineLabel}.`
        );

        return finalState;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unable to analyze request right now.";
        setAnalysisError(message);
        notify("error", "Analysis failed", message);
        throw err instanceof Error ? err : new Error(message);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [notify]
  );

  const updateProjectName = useCallback((name: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return { ...prev, projectName: name };
    });
  }, []);

  const updateFinding = useCallback(
    (
      id: string,
      patch: Partial<Pick<Finding, "title" | "detail" | "category" | "status" | "linkedQuestion" | "note">>
    ) => {
      setAnalysis((prev) => {
        if (!prev) return prev;
        const findings = prev.findings.map((f) =>
          f.id === id ? { ...f, ...patch } : f
        );
        return syncDerived({ ...prev, findings });
      });
    },
    [syncDerived]
  );

  const addUserFinding = useCallback(
    (input: {
      title: string;
      detail: string;
      category: FindingCategory;
      status: FindingStatus;
      evidenceSnippet?: string;
      linkedQuestion?: string;
    }) => {
      if (!analysis) return { ok: false, error: "No active analysis loaded." };
      let evidence: EvidenceQuote[] = [];
      if (input.evidenceSnippet?.trim()) {
        const verified = verifyQuoteInSource(analysis.originalText, input.evidenceSnippet.trim(), "original");
        if (!verified) {
          return {
            ok: false,
            error:
              "Quoted evidence must match exact text in the original message, or leave it blank and label as Unclear/Missing.",
          };
        }
        evidence = [verified];
      }
      const enforced = enforceEvidenceStatus(input.status, evidence.length);
      if (input.status === "confirmed" && enforced !== "confirmed") {
        return {
          ok: false,
          error:
            "Unsupported rule: You can only mark a finding as Confirmed if it has a matching source quote. Otherwise choose Unclear or Missing.",
        };
      }
      const newFinding: Finding = {
        id: makeId("fnd"),
        title: input.title.trim(),
        detail: input.detail.trim(),
        category: input.category,
        status: input.status,
        evidence,
        linkedQuestion: input.linkedQuestion?.trim() || undefined,
        addedByUser: true,
      };
      setAnalysis((prev) => {
        if (!prev) return prev;
        return syncDerived({ ...prev, findings: [newFinding, ...prev.findings] });
      });
      notify("success", "Finding added", "Tagged as Added by you.");
      return { ok: true };
    },
    [analysis, notify, syncDerived]
  );

  const deleteFinding = useCallback(
    (id: string) => {
      setAnalysis((prev) => {
        if (!prev) return prev;
        const findings = prev.findings.filter((f) => f.id !== id);
        return syncDerived({ ...prev, findings });
      });
      notify("info", "Finding removed");
    },
    [notify, syncDerived]
  );

  const regenerateBrief = useCallback(() => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const briefSections = generateDeterministicBrief(prev.projectName, prev.findings);
      return { ...prev, briefSections };
    });
    notify("success", "Brief rebuilt from Confirmed items", "Unresolved fields are marked To be confirmed.");
  }, [notify]);

  const updateBriefSection = useCallback((key: BriefSection["key"], content: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const briefSections = prev.briefSections.map((s) =>
        s.key === key
          ? {
              ...s,
              content,
              isTbc: content.trim().toLowerCase() === "to be confirmed" || content.trim() === "",
              editedByUser: true,
            }
          : s
      );
      return { ...prev, briefSections };
    });
  }, []);

  const toggleChecklistItem = useCallback((id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        checklist: prev.checklist.map((item) =>
          item.id === id ? { ...item, checked: !item.checked } : item
        ),
      };
    });
  }, []);

  const addChecklistItem = useCallback(
    (text: string, category = "Custom Check") => {
      const cleaned = text.trim();
      if (!cleaned) return;
      const item: ChecklistItem = {
        id: makeId("chk"),
        text: cleaned,
        category,
        checked: false,
        addedByUser: true,
      };
      setAnalysis((prev) => {
        if (!prev) return prev;
        return { ...prev, checklist: [...prev.checklist, item] };
      });
      notify("success", "Checklist item added", "Tagged as Added by you.");
    },
    [notify]
  );

  const deleteChecklistItem = useCallback((id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return { ...prev, checklist: prev.checklist.filter((i) => i.id !== id) };
    });
  }, []);

  const updateQuestion = useCallback(
    (id: string, patch: Partial<Pick<ClientQuestion, "question" | "whyItMatters" | "resolved">>) => {
      setAnalysis((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
        };
      });
    },
    []
  );

  const addCustomQuestion = useCallback(
    (question: string, category: FindingCategory, whyItMatters: string) => {
      const cleaned = question.trim();
      if (!cleaned) return;
      setAnalysis((prev) => {
        if (!prev) return prev;
        const next: ClientQuestion = {
          id: makeId("q"),
          priority: prev.questions.length + 1,
          question: cleaned,
          whyItMatters: whyItMatters.trim() || "Added manually during scope review.",
          category,
          statusOrigin: "custom",
          addedByUser: true,
          resolved: false,
        };
        return { ...prev, questions: [...prev.questions, next] };
      });
      notify("success", "Question added", "Tagged as Added by you.");
    },
    [notify]
  );

  const checkReply = useCallback(
    async (replyText: string) => {
      if (!analysis) return { ok: false, conflictsFound: 0, changesFound: 0 };
      setIsCheckingReply(true);
      try {
        const res = await fetch("/api/reply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectName: analysis.projectName,
            originalText: analysis.originalText,
            replyText: replyText.trim(),
            existingFindings: analysis.findings.map((f) => ({
              id: f.id,
              title: f.title,
              detail: f.detail,
              category: f.category,
              status: f.status,
            })),
            consentGiven: true,
            engineMode: analysis.engineMode,
            allowFallback: true,
          }),
        });

        const payload = (await res.json()) as ApiResponse<{
          conflicts: BriefAnalysisState["conflicts"];
          changes: BriefAnalysisState["replyChanges"];
        }>;

        if (!res.ok || !payload.success) {
          const msg = !payload.success
            ? payload.error.message
            : `Reply check failed (HTTP ${res.status}).`;
          notify("error", "Conflict check failed", msg);
          return { ok: false, conflictsFound: 0, changesFound: 0 };
        }

        const { conflicts, changes } = payload.data;
        setAnalysis((prev) => {
          if (!prev) return prev;
          return syncDerived({
            ...prev,
            replyText: replyText.trim(),
            replyCheckedAt: new Date().toISOString(),
            conflicts,
            replyChanges: changes,
          });
        });

        notify(
          conflicts.length > 0 ? "warning" : "success",
          conflicts.length > 0
            ? `${conflicts.length} contradiction${conflicts.length > 1 ? "s" : ""} detected`
            : "Reply checked — no contradictions",
          `Identified ${changes.length} update${changes.length === 1 ? "" : "s"} via ${
            payload.meta.engineUsed === "gemini" ? "Gemini" : "rules-only fallback"
          }.`
        );
        return { ok: true, conflictsFound: conflicts.length, changesFound: changes.length };
      } catch (err) {
        notify(
          "error",
          "Conflict check failed",
          err instanceof Error ? err.message : "Network error while checking reply."
        );
        return { ok: false, conflictsFound: 0, changesFound: 0 };
      } finally {
        setIsCheckingReply(false);
      }
    },
    [analysis, notify, syncDerived]
  );

  const resolveConflict = useCallback(
    (conflictId: string, resolution: ConflictResolution) => {
      setAnalysis((prev) => {
        if (!prev) return prev;
        const conflicts = prev.conflicts.map((c) =>
          c.id === conflictId ? { ...c, resolution } : c
        );
        const target = prev.conflicts.find((c) => c.id === conflictId);
        let findings = prev.findings;
        if (target && target.relatedFindingId) {
          findings = prev.findings.map((f) => {
            if (f.id !== target.relatedFindingId) return f;
            if (resolution === "accept_reply") {
              return {
                ...f,
                detail: `${target.replySummary} (Updated from client reply; previously: ${target.originalSummary})`,
                status: "confirmed",
                originalStatus: f.originalStatus || f.status,
                updatedFromReply: true,
                evidence: [...f.evidence.filter((e) => e.source === "original"), target.replyQuote],
              };
            }
            if (resolution === "keep_original") {
              return {
                ...f,
                note: `Conflict reviewed: keeping original statement over client reply.`,
              };
            }
            if (resolution === "ask_client") {
              return {
                ...f,
                status: "unclear",
                originalStatus: f.originalStatus || f.status,
                updatedFromReply: true,
                linkedQuestion: `Which version should govern "${target.topic}": "${target.originalSummary}" or "${target.replySummary}"?`,
              };
            }
            return f;
          });
        }
        return syncDerived({ ...prev, conflicts, findings });
      });
      notify(
        "success",
        resolution === "accept_reply"
          ? "Reply accepted & brief updated"
          : resolution === "keep_original"
          ? "Original requirement kept"
          : "Marked unclear for client follow-up"
      );
    },
    [notify, syncDerived]
  );

  const applyChangeToAnalysis = useCallback(
    (changeId: string) => {
      setAnalysis((prev) => {
        if (!prev) return prev;
        const change = prev.replyChanges.find((c) => c.id === changeId);
        if (!change || change.applied) return prev;

        let findings = [...prev.findings];
        if (change.relatedFindingId) {
          findings = findings.map((f) =>
            f.id === change.relatedFindingId
              ? {
                  ...f,
                  detail: change.afterText,
                  status: change.type === "contradiction" ? "unclear" : "confirmed",
                  originalStatus: f.originalStatus || f.status,
                  updatedFromReply: true,
                  evidence: [...f.evidence.filter((e) => e.id !== change.replyQuote.id), change.replyQuote],
                }
              : f
          );
        } else {
          findings.unshift({
            id: makeId("fnd"),
            title: change.title,
            detail: change.afterText,
            category: change.category,
            status: "confirmed",
            evidence: [change.replyQuote],
            addedByUser: false,
            updatedFromReply: true,
          });
        }

        const replyChanges = prev.replyChanges.map((c) =>
          c.id === changeId ? { ...c, applied: true } : c
        );
        return syncDerived({ ...prev, findings, replyChanges });
      });
      notify("success", "Change applied to Analysis & Brief");
    },
    [notify, syncDerived]
  );

  const applyAllChanges = useCallback(() => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      let findings = [...prev.findings];
      const replyChanges = prev.replyChanges.map((change) => {
        if (change.applied || change.type === "contradiction") return change;
        if (change.relatedFindingId) {
          findings = findings.map((f) =>
            f.id === change.relatedFindingId
              ? {
                  ...f,
                  detail: change.afterText,
                  status: "confirmed",
                  originalStatus: f.originalStatus || f.status,
                  updatedFromReply: true,
                  evidence: [...f.evidence.filter((e) => e.id !== change.replyQuote.id), change.replyQuote],
                }
              : f
          );
        } else {
          findings.unshift({
            id: makeId("fnd"),
            title: change.title,
            detail: change.afterText,
            category: change.category,
            status: "confirmed",
            evidence: [change.replyQuote],
            addedByUser: false,
            updatedFromReply: true,
          });
        }
        return { ...change, applied: true };
      });
      return syncDerived({ ...prev, findings, replyChanges });
    });
    notify("success", "Non-conflicting updates applied", "Contradictions remain open for your decision.");
  }, [notify, syncDerived]);

  const clearAllData = useCallback(() => {
    clearSessionAnalysis();
    setAnalysis(null);
    setActiveQuoteId(null);
    setActiveFindingId(null);
    notify("info", "All session data cleared", "Nothing is stored on any server.");
  }, [notify]);

  const copyToClipboard = useCallback(
    async (text: string, label = "Copied to clipboard") => {
      try {
        await navigator.clipboard.writeText(text);
        notify("success", label);
        return true;
      } catch {
        notify("error", "Could not copy", "Please select the text and copy manually.");
        return false;
      }
    },
    [notify]
  );

  return (
    <BriefReadyContext.Provider
      value={{
        analysis,
        hydrated,
        isAnalyzing,
        isCheckingReply,
        analysisError,
        lastApiMeta,
        activeQuoteId,
        activeFindingId,
        toasts,
        setActiveQuote,
        clearAnalysisError,
        runAnalysis,
        updateProjectName,
        updateFinding,
        addUserFinding,
        deleteFinding,
        regenerateBrief,
        updateBriefSection,
        toggleChecklistItem,
        addChecklistItem,
        deleteChecklistItem,
        updateQuestion,
        addCustomQuestion,
        checkReply,
        resolveConflict,
        applyChangeToAnalysis,
        applyAllChanges,
        clearAllData,
        notify,
        dismissToast,
        copyToClipboard,
      }}
    >
      {children}
    </BriefReadyContext.Provider>
  );
}

export function useBriefReady() {
  const ctx = useContext(BriefReadyContext);
  if (!ctx) throw new Error("useBriefReady must be used within BriefReadyProvider");
  return ctx;
}
