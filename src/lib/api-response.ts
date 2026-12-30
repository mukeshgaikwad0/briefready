import { NextResponse } from "next/server";
import type {
  ApiErrorCode,
  ApiErrorResponse,
  ApiFieldError,
  ApiMeta,
  ApiSuccessResponse,
} from "./schema";

const SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
  "X-Content-Type-Options": "nosniff",
};

export function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function buildMeta(
  requestId: string,
  startedAtMs: number,
  extra?: Partial<Omit<ApiMeta, "requestId" | "timestamp" | "durationMs">>
): ApiMeta {
  return {
    requestId,
    timestamp: new Date().toISOString(),
    durationMs: Math.max(0, Date.now() - startedAtMs),
    ...extra,
  };
}

export function apiSuccess<T>(
  data: T,
  meta: ApiMeta,
  status = 200
): NextResponse<ApiSuccessResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      meta,
    },
    {
      status,
      headers: SECURITY_HEADERS,
    }
  );
}

export function apiError(params: {
  code: ApiErrorCode;
  message: string;
  status: number;
  meta: ApiMeta;
  details?: ApiFieldError[];
}): NextResponse<ApiErrorResponse> {
  return NextResponse.json(
    {
      success: false,
      error: {
        code: params.code,
        message: params.message,
        ...(params.details && params.details.length > 0 ? { details: params.details } : {}),
      },
      meta: params.meta,
    },
    {
      status: params.status,
      headers: SECURITY_HEADERS,
    }
  );
}
