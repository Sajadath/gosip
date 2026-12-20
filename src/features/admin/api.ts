import type { AccountStatus, AdminOverviewStats, AdminUserDetail, AdminUserSummary, ChatBgPreset } from "@/shared/chat";
import { ApiError } from "@/features/chat/api";

async function adminRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.error ?? response.statusText,
      typeof body?.code === "string" ? body.code : undefined,
      body && typeof body === "object" ? (body as Record<string, unknown>) : undefined,
    );
  }
  return body as T;
}

export interface AdminUsersListResponse {
  users: AdminUserSummary[];
  total: number;
  page: number;
  pageSize: number;
  stats: AdminOverviewStats;
  storage?: {
    dataDir: string;
    volumeMounted: boolean;
    volumePath: string | null;
    ephemeralWarning: boolean;
  };
}

export interface AdminCreateUserPayload {
  username: string;
  displayName: string;
  password: string;
  bio?: string;
  isAdmin?: boolean;
}

export interface AdminUpdateUserPayload {
  username?: string;
  displayName?: string;
  bio?: string;
  newPassword?: string;
  revokeSessionsOnPasswordChange?: boolean;
  isAdmin?: boolean;
  status?: AccountStatus;
  suspendedUntil?: string | null;
  suspendMinutes?: number | null;
  moderationReason?: string;
  clearAvatar?: boolean;
  chatBgPreset?: ChatBgPreset;
  chatBgBlur?: number;
  chatBgDim?: number;
  clearChatBg?: boolean;
}

export const adminApi = {
  login(payload: { username: string; password: string }) {
    return adminRequest<{ ok: boolean; username: string }>("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
  logout() {
    return adminRequest<{ ok: boolean }>("/api/admin/logout", {
      method: "POST",
    });
  },
  listUsers(params: { q?: string; filter?: string; page?: number; pageSize?: number } = {}) {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.filter && params.filter !== "all") query.set("filter", params.filter);
    if (params.page) query.set("page", String(params.page));
    if (params.pageSize) query.set("pageSize", String(params.pageSize));
    const qs = query.toString();
    return adminRequest<AdminUsersListResponse>(`/api/admin/users${qs ? `?${qs}` : ""}`);
  },
  getUser(id: string) {
    return adminRequest<{ user: AdminUserDetail }>(`/api/admin/users/${encodeURIComponent(id)}`);
  },
  createUser(payload: AdminCreateUserPayload) {
    return adminRequest<{ user: AdminUserSummary }>("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
  updateUser(id: string, payload: AdminUpdateUserPayload) {
    return adminRequest<{ user: AdminUserDetail }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
  uploadUserAvatar(id: string, file: File) {
    const form = new FormData();
    form.append("file", file, file.name);
    return adminRequest<{ avatarUrl: string | null }>(`/api/admin/users/${encodeURIComponent(id)}/avatar`, {
      method: "POST",
      body: form,
    });
  },
  deleteUser(id: string) {
    return adminRequest<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
  revokeSessions(id: string, sessionId?: string) {
    const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : "";
    return adminRequest<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/sessions${qs}`, {
      method: "DELETE",
    });
  },
  removeMembership(id: string, roomId: string) {
    return adminRequest<{ ok: boolean }>(
      `/api/admin/users/${encodeURIComponent(id)}/memberships?roomId=${encodeURIComponent(roomId)}`,
      { method: "DELETE" },
    );
  },
};
