import type { Session, User } from "@prisma/client";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { AuthUser, ChatBgPreset, SessionInfo, UserPublic } from "@/shared/chat";
import { createId } from "@/shared/id";
import { avatarUrl, backgroundUrl } from "./config";
import { ensureDbReady, prisma } from "./db";
import { clientIp, HttpError } from "./http";

const scryptAsync = promisify(scrypt);

export const SESSION_COOKIE = "gosip_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const TOUCH_INTERVAL_MS = 60_000;
const SCRYPT_KEYLEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function toPublicUser(user: Pick<User, "id" | "username" | "displayName" | "bio" | "avatarPath" | "lastSeenAt">, online?: boolean): UserPublic {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    avatarUrl: avatarUrl(user.avatarPath),
    lastSeenAt: user.lastSeenAt.toISOString(),
    ...(online !== undefined ? { online } : {}),
  };
}

const VALID_BG_PRESETS = new Set<ChatBgPreset>([
  "default",
  "aurora",
  "ocean",
  "sunset",
  "emerald",
  "obsidian",
  "custom",
]);

export function toAuthUser(user: User): AuthUser {
  const imageUrl = backgroundUrl(user.chatBgPath);
  const rawPreset = (user.chatBgPreset ?? "default") as ChatBgPreset;
  const normalizedPreset: ChatBgPreset = VALID_BG_PRESETS.has(rawPreset) ? rawPreset : "default";
  return {
    ...toPublicUser(user, true),
    createdAt: user.createdAt.toISOString(),
    chatBackground: {
      preset: normalizedPreset === "custom" && !imageUrl ? "default" : normalizedPreset,
      imageUrl,
      blur: Math.max(0, Math.min(20, user.chatBgBlur ?? 0)),
      dim: Math.max(0, Math.min(80, user.chatBgDim ?? 25)),
    },
  };
}

export function toSessionInfo(session: Session, currentSessionId: string): SessionInfo {
  return {
    id: session.id,
    userAgent: session.userAgent || "Browser session",
    ipAddress: session.ipAddress || "local",
    createdAt: session.createdAt.toISOString(),
    lastUsedAt: session.lastUsedAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    current: session.id === currentSessionId,
  };
}

function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

function isSecureRequest(request?: Request): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  if (!request) return false;
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  return proto === "https";
}

export function setSessionCookie(response: NextResponse, rawToken: string, expiresAt: Date, request?: Request) {
  response.cookies.set(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse, request?: Request) {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 0,
  });
}

/** Basic CSRF protection for cookie-authenticated state-changing endpoints. */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return;
  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      throw new HttpError(403, "Cross-origin request blocked");
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(403, "Invalid request origin");
  }
}

export async function createSession(userId: string, request: Request) {
  await ensureDbReady();
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 220);
  const ipAddress = clientIp(request).slice(0, 64);

  const session = await prisma.session.create({
    data: {
      id: createId(16),
      tokenHash: hashToken(rawToken),
      userId,
      userAgent,
      ipAddress,
      expiresAt,
    },
  });

  // Lazily prune expired sessions for this user.
  void prisma.session
    .deleteMany({ where: { userId, expiresAt: { lt: new Date() } } })
    .catch(() => undefined);

  return { session, rawToken, expiresAt };
}

export interface AuthContext {
  user: User;
  session: Session;
}

export async function getSession(request?: Request): Promise<AuthContext | null> {
  await ensureDbReady();
  let rawToken: string | null = null;
  if (request) {
    rawToken = parseCookieHeader(request.headers.get("cookie"), SESSION_COOKIE);
  } else {
    const store = await cookies();
    rawToken = store.get(SESSION_COOKIE)?.value ?? null;
  }
  if (!rawToken) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: true },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  const now = Date.now();
  if (now - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
    const refreshedExpiry = new Date(now + SESSION_TTL_MS);
    void prisma.$transaction([
      prisma.session.update({
        where: { id: session.id },
        data: { lastUsedAt: new Date(now), expiresAt: refreshedExpiry },
      }),
      prisma.user.update({
        where: { id: session.userId },
        data: { lastSeenAt: new Date(now) },
      }),
    ]).catch(() => undefined);
  }

  return { user: session.user, session };
}

export async function requireAuth(request?: Request): Promise<AuthContext> {
  const ctx = await getSession(request);
  if (!ctx) throw new HttpError(401, "Sign in required");
  return ctx;
}
