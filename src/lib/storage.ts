import { BriefAnalysisState } from "@/types/briefready";

const SESSION_KEY = "briefready_ephemeral_session_v1";

/**
 * Stores analysis state ONLY in browser sessionStorage (ephemeral, cleared on tab close
 * or via Clear Data). Zero server-side storage is ever used.
 */
export function saveSessionAnalysis(state: BriefAnalysisState | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!state) {
      window.sessionStorage.removeItem(SESSION_KEY);
      return;
    }
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota issues in private browsing
  }
}

export function loadSessionAnalysis(): BriefAnalysisState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BriefAnalysisState;
  } catch {
    return null;
  }
}

export function clearSessionAnalysis(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
