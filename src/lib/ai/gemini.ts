import { ApiError, GoogleGenAI } from "@google/genai";
import { getServerEnv } from "../env";
import {
  ApiErrorCode,
  GeminiStructuredExtraction,
  GeminiStructuredExtractionSchema,
  VerifiedStructuredExtraction,
} from "../schema";
import {
  BRIEFREADY_EXTRACTION_SYSTEM_INSTRUCTION,
  buildExtractionUserPrompt,
} from "./prompts";
import { validateExtractionEvidence } from "./validator";

export class GeminiIntegrationError extends Error {
  readonly code: ApiErrorCode;
  readonly httpStatus: number;
  readonly retryable: boolean;

  constructor(
    code: ApiErrorCode,
    message: string,
    httpStatus = 502,
    retryable = false
  ) {
    super(message);
    this.name = "GeminiIntegrationError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.retryable = retryable;
  }
}

export interface GeminiClientOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  /** Optional injectable generate function for deterministic unit testing. */
  generateContentOverride?: (args: {
    model: string;
    systemInstruction: string;
    userPrompt: string;
    signal: AbortSignal;
  }) => Promise<string | undefined>;
}

export interface GeminiExtractionResult {
  raw: GeminiStructuredExtraction;
  verified: VerifiedStructuredExtraction;
  model: string;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function mapProviderError(err: unknown, timeoutMs: number): GeminiIntegrationError {
  if (err instanceof GeminiIntegrationError) return err;

  if (err instanceof Error && err.name === "AbortError") {
    return new GeminiIntegrationError(
      "GEMINI_TIMEOUT",
      `Gemini extraction timed out after ${timeoutMs}ms.`,
      504,
      true
    );
  }

  if (err instanceof ApiError) {
    if (err.status === 401 || err.status === 403) {
      return new GeminiIntegrationError(
        "GEMINI_AUTH_ERROR",
        "Gemini API rejected the server API key. Verify GEMINI_API_KEY in server environment.",
        502,
        false
      );
    }
    if (err.status === 429) {
      return new GeminiIntegrationError(
        "GEMINI_RATE_LIMITED",
        "Gemini API quota or rate limit exceeded. Retry later or switch to rules-only fallback.",
        429,
        true
      );
    }
    if (err.status === 408 || err.status === 504) {
      return new GeminiIntegrationError(
        "GEMINI_TIMEOUT",
        `Gemini API request timed out (HTTP ${err.status}).`,
        504,
        true
      );
    }
    return new GeminiIntegrationError(
      "GEMINI_UPSTREAM_ERROR",
      `Gemini API provider error (HTTP ${err.status}).`,
      502,
      err.status >= 500
    );
  }

  // Fallback inspection for non-ApiError objects carrying HTTP status
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  if (status === 429) {
    return new GeminiIntegrationError(
      "GEMINI_RATE_LIMITED",
      "Gemini API quota or rate limit exceeded. Retry later or switch to rules-only fallback.",
      429,
      true
    );
  }
  if (status === 401 || status === 403) {
    return new GeminiIntegrationError(
      "GEMINI_AUTH_ERROR",
      "Gemini API rejected server credentials. Verify GEMINI_API_KEY.",
      502,
      false
    );
  }

  return new GeminiIntegrationError(
    "GEMINI_UPSTREAM_ERROR",
    "Unable to complete Gemini API request from the server.",
    502,
    true
  );
}

/**
 * Parses and strictly validates raw text from Gemini against the 7-domain Zod schema.
 * Rejects empty text, malformed JSON, missing domain arrays, or invalid enum values.
 */
export function parseAndValidateGeminiPayload(
  rawText: string | undefined
): GeminiStructuredExtraction {
  if (!rawText || rawText.trim().length === 0) {
    throw new GeminiIntegrationError(
      "GEMINI_INVALID_OUTPUT",
      "Gemini returned an empty response payload.",
      502,
      true
    );
  }

  let jsonValue: unknown;
  try {
    jsonValue = JSON.parse(stripJsonFences(rawText));
  } catch {
    throw new GeminiIntegrationError(
      "GEMINI_INVALID_OUTPUT",
      "Gemini returned malformed JSON that could not be parsed.",
      502,
      true
    );
  }

  const parsed = GeminiStructuredExtractionSchema.safeParse(jsonValue);
  if (!parsed.success) {
    const firstIssues = parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    throw new GeminiIntegrationError(
      "GEMINI_INVALID_OUTPUT",
      `Gemini JSON failed strict Zod validation (${firstIssues}).`,
      502,
      true
    );
  }

  const totalItems =
    parsed.data.deliverables.length +
    parsed.data.features.length +
    parsed.data.constraints.length +
    parsed.data.deadlines.length +
    parsed.data.responsibilities.length +
    parsed.data.design_requirements.length +
    parsed.data.acceptance_criteria.length;

  if (totalItems === 0) {
    throw new GeminiIntegrationError(
      "GEMINI_INVALID_OUTPUT",
      "Gemini returned an incomplete extraction with zero items across all 7 domains.",
      502,
      true
    );
  }

  return parsed.data;
}

/**
 * Extracts structured, evidence-backed requirements across all 7 BriefReady domains
 * using the official Google GenAI SDK (`@google/genai`), strictly server-side.
 *
 * Security & Reliability:
 * - Reads `GEMINI_API_KEY` server-side only (never exposed to browser bundles).
 * - Wraps untrusted client text inside a randomized nonce delimiter.
 * - Enforces request timeout via AbortController + Promise deadline.
 * - Validates JSON strictly with Zod and rejects malformed/incomplete responses.
 * - Computes quote character offsets deterministically in code, never via AI output.
 */
export async function extractRequirementsWithGemini(
  params: {
    clientText: string;
    projectName?: string;
  },
  options: GeminiClientOptions = {}
): Promise<GeminiExtractionResult> {
  const env = getServerEnv();
  const apiKey = options.apiKey ?? env.geminiApiKey;
  const model = options.model ?? env.geminiModel;
  const timeoutMs = options.timeoutMs ?? env.geminiTimeoutMs;

  if (!options.generateContentOverride && !apiKey) {
    throw new GeminiIntegrationError(
      "GEMINI_NOT_CONFIGURED",
      "GEMINI_API_KEY is not configured on the server.",
      503,
      true
    );
  }

  const userPrompt = buildExtractionUserPrompt({
    clientText: params.clientText,
    projectName: params.projectName,
  });

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const callPromise = options.generateContentOverride
      ? options.generateContentOverride({
          model,
          systemInstruction: BRIEFREADY_EXTRACTION_SYSTEM_INSTRUCTION,
          userPrompt,
          signal: controller.signal,
        })
      : (async () => {
          const ai = new GoogleGenAI({ apiKey: apiKey! });
          const response = await ai.models.generateContent({
            model,
            contents: userPrompt,
            config: {
              systemInstruction: BRIEFREADY_EXTRACTION_SYSTEM_INSTRUCTION,
              temperature: 0.1,
              topP: 0.8,
              responseMimeType: "application/json",
              abortSignal: controller.signal,
            },
          });
          return response.text;
        })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        const err = new Error(`Timed out after ${timeoutMs}ms`);
        err.name = "AbortError";
        reject(err);
      }, timeoutMs);
    });

    const rawText = await Promise.race([callPromise, timeoutPromise]);
    const validated = parseAndValidateGeminiPayload(rawText);
    const verified = validateExtractionEvidence(params.clientText, validated);

    return {
      raw: validated,
      verified,
      model,
    };
  } catch (err) {
    throw mapProviderError(err, timeoutMs);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
