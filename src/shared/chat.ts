/** "public" (the lounge), "private" (the legacy /mine space) or a private room code like "k7mq-2xpa-9tfz". */
export type Room = string;

export type RoomKind = "lounge" | "space" | "private";

export interface RoomInfo {
  id: Room;
  kind: RoomKind;
  title: string;
  href: string;
  createdAt?: string;
  createdBy?: { id: string; name: string };
}

export const BUILTIN_ROOMS = {
  public: { id: "public", kind: "lounge", title: "Gosip Lounge", href: "/chat" },
  private: { id: "private", kind: "space", title: "Private Space", href: "/mine" },
} as const satisfies Record<string, RoomInfo>;

export function isBuiltinRoom(value: string): value is keyof typeof BUILTIN_ROOMS {
  return Object.hasOwn(BUILTIN_ROOMS, value);
}

/** Unambiguous alphabet: no 0/o, 1/l/i. */
export const ROOM_CODE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const ROOM_CODE_PATTERN = /^[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}$/;

/** Accepts codes typed loosely ("K7MQ 2XPA 9TFZ", "k7mq2xpa9tfz") or pasted invite links. */
export function normalizeRoomCode(input: string): string | null {
  let raw = input.trim();
  const fromLink = raw.match(/\/r\/([^/?#\s]+)/);
  if (fromLink) raw = fromLink[1];
  const compact = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (compact.length !== 12) return null;
  const code = `${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8)}`;
  return ROOM_CODE_PATTERN.test(code) ? code : null;
}

export function isRoomId(value: unknown): value is Room {
  return typeof value === "string" && (isBuiltinRoom(value) || ROOM_CODE_PATTERN.test(value));
}

export const roomHref = (code: string) => `/r/${code}`;

export const LIMITS = {
  maxUploadBytes: 500 * 1024 * 1024,
  maxTextLength: 10_000,
  maxNameLength: 32,
  maxRoomTitleLength: 48,
  pageSize: 50,
  replySnippetLength: 200,
  maxReactionsPerMessage: 24,
  maxVoiceSeconds: 15 * 60,
  waveformBars: 48,
} as const;

export type AttachmentKind = "image" | "video" | "audio" | "file";

export interface Attachment {
  url: string;
  fileName: string;
  kind: AttachmentKind;
  size?: number;
  mime?: string;
  width?: number;
  height?: number;
  duration?: number;
  placeholder?: string;
  /** Recorded in-app; rendered as a voice message rather than an audio file. */
  voice?: boolean;
  /** Normalized peaks (0-1) captured while recording. */
  waveform?: number[];
}

export interface ReplyPreview {
  id: string;
  name: string;
  text?: string;
  attachment?: Pick<Attachment, "kind" | "url" | "fileName" | "voice">;
}

export interface ReactionUser {
  id: string;
  name: string;
}

export interface Reaction {
  emoji: string;
  users: ReactionUser[];
}

export type MessageStatus = "sending" | "failed";

export interface Message {
  id: string;
  text: string;
  sender: { name: string; id?: string };
  createdAt: string;
  attachment?: Attachment;
  replyTo?: ReplyPreview;
  reactions?: Reaction[];
  /** Client-only delivery state for optimistic messages. */
  status?: MessageStatus;
}

export interface MessagePage {
  messages: Message[];
  nextCursor: string | null;
}

export interface Member {
  id: string;
  name: string;
  online: boolean;
  joinedAt: string;
  lastSeenAt: string;
  owner?: boolean;
}

export type ServerEvent =
  | { type: "ready"; members: Member[] }
  | { type: "members"; members: Member[] }
  | { type: "message.created"; message: Message }
  | { type: "message.deleted"; id: string }
  | { type: "message.reactions"; id: string; reactions: Reaction[] }
  | { type: "typing"; clientId: string; name: string; activity: Activity };

export type Activity = "typing" | "recording";
