import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { assertSameOrigin } from "./auth";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function json<T>(body: T, init?: ResponseInit) {
  return NextResponse.json(body, {
    ...init,
    headers: { "Cache-Control": "no-store", ...init?.headers },
  });
}

function toErrorResponse(error: unknown) {
  if (error instanceof HttpError) {
    return json(
      {
        error: error.message,
        ...(error.code ? { code: error.code } : {}),
        ...(error.data ?? {}),
      },
      { status: error.status },
    );
  }
  if (error instanceof ZodError) {
    return json({ error: error.issues[0]?.message ?? "Invalid request", issues: error.issues }, { status: 400 });
  }
  console.error("[api] unexpected error", error);
  return json({ error: "Something went wrong on our side" }, { status: 500 });
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Wraps a route handler so thrown HttpError/ZodError turn into proper JSON responses. */
export function handler<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      const first = args[0];
      if (first instanceof Request && MUTATING_METHODS.has(first.method.toUpperCase())) {
        assertSameOrigin(first);
      }
      return await fn(...args);
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON");
  }
}
