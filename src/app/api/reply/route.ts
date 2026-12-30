import { NextRequest } from "next/server";
import { detectReplyConflicts } from "@/lib/ai/conflicts";
import { GeminiIntegrationError } from "@/lib/ai/gemini";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import {
  ANALYZE_LIMITS,
  ApiFieldError,
  ReplyAnalyzeRequestSchema,
} from "@/lib/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/reply
 * Stateless server-side Client Reply Loop & Conflict Detection endpoint.
 * Never persists client messages; verifies both original and reply quotes verbatim.
 */
export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const startedAt = Date.now();

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return apiError({
      code: "INVALID_CONTENT_TYPE",
      message: "Content-Type header must be application/json.",
      status: 415,
      meta: buildMeta(requestId, startedAt),
    });
  }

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

  const parsed = ReplyAnalyzeRequestSchema.safeParse(jsonBody);
  if (!parsed.success) {
    const details: ApiFieldError[] = parsed.error.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      message: issue.message,
    }));
    const consentOnly =
      details.length > 0 && details.every((d) => d.field === "consentGiven");

    return apiError({
      code: consentOnly ? "CONSENT_REQUIRED" : "VALIDATION_ERROR",
      message: consentOnly
        ? "Explicit consent is required before checking a client reply."
        : "Invalid reply analysis request.",
      status: consentOnly ? 403 : 400,
      details,
      meta: buildMeta(requestId, startedAt),
    });
  }

  try {
    const result = await detectReplyConflicts(parsed.data);
    return apiSuccess(
      {
        conflicts: result.conflicts,
        changes: result.changes,
        rejectedQuotesCount: result.rejectedQuotesCount,
        warnings: result.warnings,
      },
      buildMeta(requestId, startedAt, {
        engineRequested: parsed.data.engineMode,
        engineUsed: result.engineUsed,
        fallbackUsed: result.fallbackUsed,
        requiresManualReview: true,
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
      message: "An unexpected server error occurred while checking reply conflicts.",
      status: 500,
      meta: buildMeta(requestId, startedAt),
    });
  }
}
