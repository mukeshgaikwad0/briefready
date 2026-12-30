import { ANALYZE_LIMITS } from "./schema";

/**
 * Server-only environment configuration loader.
 * Never import this module from a Client Component ("use client").
 */
export interface ServerEnvConfig {
  geminiApiKey: string | null;
  geminiModel: string;
  geminiTimeoutMs: number;
  geminiApiBaseUrl: string;
  minClientTextChars: number;
  maxClientTextChars: number;
}

function assertServerRuntime() {
  if (typeof window !== "undefined") {
    throw new Error("src/lib/env.ts must only be imported in server-side code.");
  }
}

function parsePositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

export function getServerEnv(): ServerEnvConfig {
  assertServerRuntime();

  const rawKey = process.env.GEMINI_API_KEY?.trim();
  const geminiApiKey = rawKey && rawKey.length > 0 ? rawKey : null;

  return {
    geminiApiKey,
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    geminiTimeoutMs: parsePositiveInt(process.env.GEMINI_TIMEOUT_MS, 20_000, 3_000, 60_000),
    geminiApiBaseUrl:
      process.env.GEMINI_API_BASE_URL?.trim().replace(/\/+$/, "") ||
      "https://generativelanguage.googleapis.com/v1beta",
    minClientTextChars: parsePositiveInt(
      process.env.ANALYZE_MIN_CHARS,
      ANALYZE_LIMITS.MIN_CLIENT_TEXT_CHARS,
      10,
      500
    ),
    maxClientTextChars: parsePositiveInt(
      process.env.ANALYZE_MAX_CHARS,
      ANALYZE_LIMITS.MAX_CLIENT_TEXT_CHARS,
      500,
      50_000
    ),
  };
}

/**
 * Safe public status summary with zero secret exposure.
 */
export function getSafeBackendCapabilities() {
  const env = getServerEnv();
  return {
    geminiConfigured: Boolean(env.geminiApiKey),
    model: env.geminiModel,
    timeoutMs: env.geminiTimeoutMs,
    supportedModes: ["smart", "rules_only"] as const,
    limits: {
      minClientTextChars: env.minClientTextChars,
      maxClientTextChars: env.maxClientTextChars,
      maxProjectNameChars: ANALYZE_LIMITS.MAX_PROJECT_NAME_CHARS,
      maxRequestBodyBytes: ANALYZE_LIMITS.MAX_REQUEST_BODY_BYTES,
    },
    privacy: {
      serverStorage: false,
      authenticationRequired: false,
      consentRequired: true,
    },
  };
}
