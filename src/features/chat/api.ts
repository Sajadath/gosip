import type {
  Activity,
  AuthUser,
  BannedMember,
  ChatBgPreset,
  LiveStreamInfo,
  Member,
  Message,
  MessagePage,
  Reaction,
  Room,
  RoomInfo,
  RoomJoinPreview,
  SessionInfo,
  StreamSignalPayload,
  UserPublic,
} from "@/shared/chat";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const base = (room: Room) => `/api/chat/${encodeURIComponent(room)}`;

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(0, "You appear to be offline");
  }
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

const jsonRequest = (method: "POST" | "PATCH" | "DELETE", body?: unknown): RequestInit => ({
  method,
  headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
  body: body !== undefined ? JSON.stringify(body) : undefined,
});

export interface UploadProgress {
  fraction: number;
  loaded: number;
  total: number;
  speedBps: number;
}

function uploadMultipart<T>(
  url: string,
  form: FormData,
  onProgress?: (info: UploadProgress) => void,
) {
  const xhr = new XMLHttpRequest();
  let lastTime = performance.now();
  let lastLoaded = 0;
  let smoothedSpeed = 0;

  const promise = new Promise<T>((resolve, reject) => {
    xhr.open("POST", url);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !onProgress) return;
      const now = performance.now();
      const dt = (now - lastTime) / 1000;
      if (dt >= 0.15) {
        const instant = (event.loaded - lastLoaded) / dt;
        smoothedSpeed = smoothedSpeed > 0 ? smoothedSpeed * 0.65 + instant * 0.35 : instant;
        lastTime = now;
        lastLoaded = event.loaded;
      }
      onProgress({
        fraction: event.total > 0 ? Math.min(1, event.loaded / event.total) : 0,
        loaded: event.loaded,
        total: event.total,
        speedBps: Math.max(0, Math.round(smoothedSpeed)),
      });
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as T);
      else reject(new ApiError(xhr.status, xhr.response?.error ?? "Upload failed"));
    };
    xhr.onerror = () => reject(new ApiError(0, "Network error while uploading"));
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    xhr.send(form);
  });

  return { promise, abort: () => xhr.abort() };
}

export interface SendMessagePayload {
  id: string;
  text: string;
  replyToId?: string;
}

export interface UploadFields {
  id: string;
  text?: string;
  replyToId?: string;
  voice?: boolean;
  duration?: number;
  waveform?: number[];
}

function toFormValue(value: unknown) {
  if (value === undefined || value === null || value === "" || value === false) return null;
  if (value === true) return "1";
  if (Array.isArray(value)) return JSON.stringify(value);
  return String(value);
}

export const authApi = {
  me() {
    return request<{ user: AuthUser | null }>("/api/auth/me");
  },
  checkUsername(username: string, displayName: string) {
    return request<{username: string; inviteRequired: boolean}>("/api/auth/availability", jsonRequest("POST", {username, displayName}));
  },
  register(payload: { username: string; displayName: string; password: string; bio?: string;invite?:string }) {
    return request<{ user: AuthUser }>("/api/auth/register", jsonRequest("POST", payload));
  },
  login(payload: { username: string; password: string }) {
    return request<{ user: AuthUser }>("/api/auth/login", jsonRequest("POST", payload));
  },
  logout() {
    return request<{ ok: boolean }>("/api/auth/logout", jsonRequest("POST"));
  },
  updateProfile(payload: { displayName?: string; username?: string; bio?: string }) {
    return request<{ user: AuthUser }>("/api/auth/me", jsonRequest("PATCH", payload));
  },
  changePassword(payload: { currentPassword: string; newPassword: string }) {
    return request<{ ok: boolean }>("/api/auth/password", jsonRequest("POST", payload));
  },
  deleteAccount(password: string) {
    return request<{ ok: boolean }>("/api/auth/me", jsonRequest("DELETE", { password }));
  },
  uploadAvatar(file: File, onProgress?: (info: UploadProgress) => void) {
    const form = new FormData();
    form.append("file", file, file.name);
    return uploadMultipart<{ user: AuthUser }>("/api/auth/avatar", form, onProgress);
  },
  removeAvatar() {
    return request<{ user: AuthUser }>("/api/auth/avatar", jsonRequest("DELETE"));
  },
  uploadBackground(file: File, onProgress?: (info: UploadProgress) => void) {
    const form = new FormData();
    form.append("file", file, file.name);
    return uploadMultipart<{ user: AuthUser }>("/api/auth/background", form, onProgress);
  },
  updateBackground(payload: { preset?: ChatBgPreset; blur?: number; dim?: number; clearCustomImage?: boolean }) {
    return request<{ user: AuthUser }>("/api/auth/background", jsonRequest("PATCH", payload));
  },
  resetBackground() {
    return request<{ user: AuthUser }>("/api/auth/background", jsonRequest("DELETE"));
  },
  sessions() {
    return request<{ sessions: SessionInfo[] }>("/api/auth/sessions");
  },
  revokeSession(id?: string) {
    const url = id ? `/api/auth/sessions?id=${encodeURIComponent(id)}` : "/api/auth/sessions";
    return request<{ sessions: SessionInfo[] }>(url, jsonRequest("DELETE"));
  },
};

export const usersApi = {
  search(q: string) {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    return request<{ users: UserPublic[] }>(`/api/users/search?${params}`);
  },
  get(id: string) {
    return request<{ user: UserPublic & { sharedGroupsCount: number }; isSelf: boolean }>(
      `/api/users/${encodeURIComponent(id)}`,
    );
  },
};

export const roomsApi = {
  list() {
    return request<{ rooms: RoomInfo[] }>("/api/rooms");
  },
  create(payload: {
    title: string;
    description?: string;
    password: string;
    allowMemberAdd?: boolean;
    memberUsernames?: string[];
  }) {
    return request<{ room: RoomInfo }>("/api/rooms", jsonRequest("POST", payload));
  },
  lookupDm(payload: { username?: string; userId?: string }) {
    const params = new URLSearchParams();
    if (payload.userId) params.set("userId", payload.userId);
    if (payload.username) params.set("username", payload.username);
    return request<{ room: RoomInfo | null; target: UserPublic }>(`/api/rooms/dm?${params}`);
  },
  dm(payload: {
    username?: string;
    userId?: string;
    initialMessage?: { id?: string; text: string };
  }) {
    return request<{ room: RoomInfo; message?: Message }>("/api/rooms/dm", jsonRequest("POST", payload));
  },
  uploadFirstDm(
    targetUserId: string,
    file: File,
    fields: UploadFields,
    onProgress: (info: UploadProgress) => void,
  ) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      const formValue = toFormValue(value);
      if (formValue !== null) form.append(key, formValue);
    }
    form.append("file", file, file.name);
    return uploadMultipart<{ room: RoomInfo; message: Message }>(
      `/api/rooms/dm/upload?targetUserId=${encodeURIComponent(targetUserId)}`,
      form,
      onProgress,
    );
  },
  saved() {
    return request<{ room: RoomInfo }>("/api/rooms/saved");
  },
  join(code: string, password?: string) {
    return request<{ room: RoomInfo }>("/api/rooms/join", jsonRequest("POST", { code, password }));
  },
  get(room: Room) {
    return request<{ room: RoomInfo }>(base(room));
  },
  update(
    room: Room,
    patch: {
      title?: string;
      description?: string;
      pinnedMessageId?: string | null;
      resetInviteCode?: boolean;
      password?: string;
      allowMemberAdd?: boolean;
    },
  ) {
    return request<{ room: RoomInfo }>(base(room), jsonRequest("PATCH", patch));
  },
  remove(room: Room, scope: "me" | "both" = "both") {
    return request<{ ok: boolean; scope: "me" | "both"; purged: boolean }>(
      base(room),
      jsonRequest("DELETE", { scope }),
    );
  },
  leave(room: Room, options: { deleteForEveryone?: boolean } = {}) {
    return request<{ ok: boolean; deletedRoom: boolean }>(
      `${base(room)}/leave`,
      jsonRequest("POST", options),
    );
  },
  markRead(room: Room) {
    return fetch(`${base(room)}/read`, { ...jsonRequest("POST"), keepalive: true }).catch(() => undefined);
  },
  setMute(room: Room, muted: boolean, durationMinutes?: number | null) {
    return request<{ muted: boolean; mutedUntil: string | null }>(
      `${base(room)}/mute`,
      jsonRequest("PATCH", { muted, durationMinutes: durationMinutes ?? null }),
    );
  },
  uploadAvatar(room: Room, file: File, onProgress?: (info: UploadProgress) => void) {
    const form = new FormData();
    form.append("file", file, file.name);
    return uploadMultipart<{ room: RoomInfo }>(`${base(room)}/avatar`, form, onProgress);
  },
  removeAvatar(room: Room) {
    return request<{ room: RoomInfo }>(`${base(room)}/avatar`, jsonRequest("DELETE"));
  },
};

export function extractPasswordPreview(error: unknown): RoomJoinPreview | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code !== "PASSWORD_REQUIRED" && error.code !== "INVALID_ROOM_PASSWORD") return null;
  const preview = error.data?.preview;
  if (preview && typeof preview === "object" && "title" in preview) {
    return preview as RoomJoinPreview;
  }
  return null;
}

export const chatApi = {
  list(room: Room, cursor: string | null, signal?: AbortSignal) {
    const params = new URLSearchParams();
    if (cursor) params.set("cursor", cursor);
    return request<MessagePage>(`${base(room)}/messages?${params}`, { signal });
  },

  send(room: Room, payload: SendMessagePayload) {
    return request<{ message: Message }>(`${base(room)}/messages`, jsonRequest("POST", payload));
  },

  edit(room: Room, id: string, text: string) {
    return request<{ message: Message }>(
      `${base(room)}/messages/${encodeURIComponent(id)}`,
      jsonRequest("PATCH", { text }),
    );
  },

  async remove(room: Room, id: string) {
    try {
      await request(`${base(room)}/messages/${encodeURIComponent(id)}`, jsonRequest("DELETE"));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return;
      throw error;
    }
  },

  react(room: Room, id: string, emoji: string) {
    return request<{ reactions: Reaction[] }>(
      `${base(room)}/messages/${encodeURIComponent(id)}/reactions`,
      jsonRequest("POST", { emoji }),
    );
  },

  forward(
    room: Room,
    id: string,
    payload: { targetRoomIds?: string[]; targetUserIds?: string[]; comment?: string },
  ) {
    return request<{ forwardedCount: number; targetRooms: RoomInfo[] }>(
      `${base(room)}/messages/${encodeURIComponent(id)}/forward`,
      jsonRequest("POST", payload),
    );
  },

  forwardBatch(
    room: Room,
    payload: { messageIds: string[]; targetRoomIds?: string[]; targetUserIds?: string[]; comment?: string },
  ) {
    return request<{ forwardedMessages: number; forwardedRooms: number; targetRooms: RoomInfo[] }>(
      `${base(room)}/messages/forward`,
      jsonRequest("POST", payload),
    );
  },

  deleteBatch(room: Room, messageIds: string[]) {
    return request<{ deletedIds: string[]; skippedCount: number }>(
      `${base(room)}/messages/batch-delete`,
      jsonRequest("POST", { messageIds }),
    );
  },

  members(room: Room) {
    return request<{ members: Member[]; banned: BannedMember[] }>(`${base(room)}/members`);
  },

  addMember(room: Room, payload: { username?: string; userId?: string }) {
    return request<{ members: Member[] }>(`${base(room)}/members`, jsonRequest("POST", payload));
  },

  setMemberRole(room: Room, userId: string, role: "admin" | "member") {
    return request<{ members: Member[] }>(
      `${base(room)}/members/${encodeURIComponent(userId)}`,
      jsonRequest("PATCH", { role }),
    );
  },

  updateMemberPermissions(
    room: Room,
    userId: string,
    patch: { role?: "admin" | "member"; canAddMembers?: boolean },
  ) {
    return request<{ members: Member[] }>(
      `${base(room)}/members/${encodeURIComponent(userId)}`,
      jsonRequest("PATCH", patch),
    );
  },

  kickMember(room: Room, userId: string, options: { ban?: boolean; reason?: string } = {}) {
    return request<{ members: Member[]; banned: BannedMember[] }>(
      `${base(room)}/members/${encodeURIComponent(userId)}`,
      jsonRequest("DELETE", options),
    );
  },

  unbanMember(room: Room, userId: string) {
    return request<{ banned: BannedMember[] }>(
      `${base(room)}/bans/${encodeURIComponent(userId)}`,
      jsonRequest("DELETE"),
    );
  },

  typing(room: Room, activity: Activity) {
    return fetch(`${base(room)}/typing`, { ...jsonRequest("POST", { activity }), keepalive: true }).catch(
      () => undefined,
    );
  },

  /** XHR with live byte count, fraction, and smoothed upload speed. */
  upload(room: Room, file: File, fields: UploadFields, onProgress: (info: UploadProgress) => void) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      const formValue = toFormValue(value);
      if (formValue !== null) form.append(key, formValue);
    }
    form.append("file", file, file.name);
    return uploadMultipart<{ message: Message }>(`${base(room)}/upload`, form, onProgress);
  },
};

export function downloadUrl(url: string, fileName: string) {
  return `${url}?download=1&name=${encodeURIComponent(fileName)}`;
}

export function thumbnailUrl(url: string, width: 160 | 240 | 480 | 680 | 960 = 680) {
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}w=${width}`;
}

export const streamApi = {
  listAll() {
    return request<{ streams: LiveStreamInfo[] }>("/api/streams");
  },
  start(room: Room, payload: { peerId: string; title?: string; hasAudio: boolean }) {
    return request<{ stream: LiveStreamInfo; message: Message }>(
      `${base(room)}/stream`,
      jsonRequest("POST", payload),
    );
  },
  update(room: Room, payload: { streamId: string; title?: string; hasAudio?: boolean }) {
    return request<{ stream: LiveStreamInfo }>(
      `${base(room)}/stream`,
      jsonRequest("PATCH", payload),
    );
  },
  stop(room: Room, streamId: string) {
    return request<{ ok: boolean }>(`${base(room)}/stream`, jsonRequest("DELETE", { streamId }));
  },
  join(room: Room, streamId: string, peerId: string) {
    return request<{ stream: LiveStreamInfo }>(
      `${base(room)}/stream/join`,
      jsonRequest("POST", { streamId, peerId }),
    );
  },
  leave(room: Room, streamId: string, peerId: string) {
    return fetch(`${base(room)}/stream/leave`, {
      ...jsonRequest("POST", { streamId, peerId }),
      keepalive: true,
    }).catch(() => undefined);
  },
  signal(
    room: Room,
    payload: { streamId: string; fromPeerId: string; toPeerId: string; signal: StreamSignalPayload },
  ) {
    return request<{ ok: boolean }>(`${base(room)}/stream/signal`, jsonRequest("POST", payload));
  },
};
