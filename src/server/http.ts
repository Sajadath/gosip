import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { Room } from "@/shared/chat";
import { getRoomInfo } from "./rooms";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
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
    return json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return json({ error: error.issues[0]?.message ?? "Invalid request", issues: error.issues }, { status: 400 });
  }
  console.error("[api] unexpected error", error);
  return json({ error: "Something went wrong on our side" }, { status: 500 });
}

/** Wraps a route handler so thrown HttpError/ZodError turn into proper JSON responses. */
export function handler<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

/** Resolves the `[room]` segment to an existing room, or throws a 404. */
export async function resolveRoom(params: Promise<{ room: string }>): Promise<Room> {
  const { room } = await params;
  if (!(await getRoomInfo(room))) throw new HttpError(404, "Room not found");
  return room;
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
