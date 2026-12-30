import { NextRequest } from "next/server";
import { runAnalyzeService } from "@/lib/analyze-service";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { getSafeBackendCapabilities, getServerEnv } from "@/lib/env";
import { GeminiIntegrationError } from "@/lib/gemini";
import { ANALYZE_LIMITS, AnalyzeRequestSchema, ApiFieldError } from "@/lib/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/analyze
 * Returns safe backend readiness & input limit metadata (never exposes secrets).
 */
export async function GET() {
  const requestId = createRequestId();
  const startedAt = Date.now();
  const capabilities = getSafeBackendCapabilities();
  return apiSuccess(capabilities, buildMeta(requestId, startedAt));
}

/**
 * POST /api/analyze
 * Validates request headers, payload size, JSON body, consent, and length limits
 * before delegating to the stateless analysis service.
 */
export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const startedAt = Date.now();

  // 1. Validate Content-Type
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return apiError({
      code: "INVALID_CONTENT_TYPE",
      message: "Content-Type header must be application/json.",
      status: 415,
      meta: buildMeta(requestId, startedAt),
    });
  }

  // 2. Enforce payload byte limit early via Content-Length when present
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(contentLength) && contentLength > ANALYZE_LIMITS.MAX_REQUEST_BODY_BYTES) {
      return apiError({
        code: "PAYLOAD_TOO_LARGE",
        message: `Request body exceeds maximum allowed size of ${ANALYZE_LIMITS.MAX_REQUEST_BODY_BYTES} bytes.`,
        status: 413,
        meta: buildMeta(requestId, startedAt),
      });
    }
  }

  // 3. Read raw body and enforce byte limit reliably
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return apiError({
      code: "INVALID_JSON",
      message: "Unable to read request body.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  if (Buffer.byteLength(rawBody, "utf8") > ANALYZE_LIMITS.MAX_REQUEST_BODY_BYTES) {
    return apiError({
      code: "PAYLOAD_TOO_LARGE",
      message: `Request body exceeds maximum allowed size of ${ANALYZE_LIMITS.MAX_REQUEST_BODY_BYTES} bytes.`,
      status: 413,
      meta: buildMeta(requestId, startedAt),
    });
  }

  // 4. Parse JSON safely
  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return apiError({
      code: "INVALID_JSON",
      message: "Request body must be valid JSON.",
      status: 400,
      meta: buildMeta(requestId, startedAt),
    });
  }

  // 5. Validate request contract with Zod
  const parsed = AnalyzeRequestSchema.safeParse(jsonBody);
  if (!parsed.success) {
    const details: ApiFieldError[] = parsed.error.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      message: issue.message,
    }));

    const isConsentOnly =
      details.length > 0 && details.every((d) => d.field === "consentGiven");

    return apiError({
      code: isConsentOnly ? "CONSENT_REQUIRED" : "VALIDATION_ERROR",
      message: isConsentOnly
        ? "Explicit processing consent is required before analyzing a client message."
        : "Invalid request payload. Please review the validation details.",
      status: isConsentOnly ? 403 : 400,
      details,
      meta: buildMeta(requestId, startedAt),
    });
  }

  // 6. Apply configurable env character bounds if stricter than schema defaults
  const env = getServerEnv();
  const textLen = parsed.data.clientText.length;
  if (textLen < env.minClientTextChars || textLen > env.maxClientTextChars) {
    return apiError({
      code: "VALIDATION_ERROR",
      message: `clientText length must be between ${env.minClientTextChars} and ${env.maxClientTextChars} characters.`,
      status: 400,
      details: [
        {
          field: "clientText",
          message: `Received ${textLen} characters; allowed range is ${env.minClientTextChars}–${env.maxClientTextChars}.`,
        },
      ],
      meta: buildMeta(requestId, startedAt),
    });
  }

  // 7. Execute stateless analysis service
  try {
    const result = await runAnalyzeService(parsed.data);
    return apiSuccess(
      result.extraction
        ? { ...result.analysis, structuredExtraction: result.extraction }
        : result.analysis,
      buildMeta(requestId, startedAt, {
        engineRequested: parsed.data.engineMode,
        engineUsed: result.engineUsed,
        fallbackUsed: result.fallbackUsed,
        requiresManualReview: result.requiresManualReview,
        ...(result.model ? { model: result.model } : {}),
      }),
      200
    );
  } catch (err) {
    if (err instanceof GeminiIntegrationError) {
      return apiError({
        code: err.code,
        message: err.message,
        status: err.httpStatus,
        meta: buildMeta(requestId, startedAt, {
          engineRequested: parsed.data.engineMode,
        }),
      });
    }

    return apiError({
      code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred while analyzing the request.",
      status: 500,
      meta: buildMeta(requestId, startedAt, {
        engineRequested: parsed.data.engineMode,
      }),
    });
  }
}
