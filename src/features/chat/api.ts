import type { Activity, Member, Message, MessagePage, Reaction, Room, RoomInfo } from "@/shared/chat";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const base = (room: Room) => `/api/chat/${room}`;

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(0, "You appear to be offline");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, body?.error ?? response.statusText);
  return body as T;
}

const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export interface SendMessagePayload {
  id: string;
  text: string;
  name: string;
  senderId: string;
  replyToId?: string;
}

export interface UploadFields {
  id: string;
  name: string;
  senderId: string;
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

export const roomsApi = {
  create(payload: { title?: string; clientId: string; name: string }) {
    return request<{ room: RoomInfo }>("/api/rooms", postJson(payload));
  },
  get(room: Room) {
    return request<{ room: RoomInfo }>(base(room));
  },
};

export const chatApi = {
  list(room: Room, cursor: string | null, signal?: AbortSignal) {
    const params = new URLSearchParams();
    if (cursor) params.set("cursor", cursor);
    return request<MessagePage>(`${base(room)}/messages?${params}`, { signal });
  },

  send(room: Room, payload: SendMessagePayload) {
    return request<{ message: Message }>(`${base(room)}/messages`, postJson(payload));
  },

  async remove(room: Room, id: string) {
    try {
      await request(`${base(room)}/messages/${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return;
      throw error;
    }
  },

  react(room: Room, id: string, payload: { emoji: string; clientId: string; name: string }) {
    return request<{ reactions: Reaction[] }>(
      `${base(room)}/messages/${encodeURIComponent(id)}/reactions`,
      postJson(payload),
    );
  },

  members(room: Room) {
    return request<{ members: Member[] }>(`${base(room)}/members`);
  },

  typing(room: Room, payload: { clientId: string; name: string; activity: Activity }) {
    return fetch(`${base(room)}/typing`, { ...postJson(payload), keepalive: true }).catch(() => undefined);
  },

  /** XHR rather than fetch, because fetch still has no upload progress events. */
  upload(room: Room, file: File, fields: UploadFields, onProgress: (fraction: number) => void) {
    const xhr = new XMLHttpRequest();
    const promise = new Promise<{ message: Message }>((resolve, reject) => {
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) {
        const formValue = toFormValue(value);
        if (formValue !== null) form.append(key, formValue);
      }
      form.append("file", file, file.name);

      xhr.open("POST", `${base(room)}/upload`);
      xhr.responseType = "json";
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(event.loaded / event.total);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response);
        else reject(new ApiError(xhr.status, xhr.response?.error ?? "Upload failed"));
      };
      xhr.onerror = () => reject(new ApiError(0, "Network error while uploading"));
      xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
      xhr.send(form);
    });
    return { promise, abort: () => xhr.abort() };
  },
};

export function downloadUrl(url: string, fileName: string) {
  return `${url}?download=1&name=${encodeURIComponent(fileName)}`;
}
