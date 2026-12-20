/** Room id: "public" (Gosip Lounge), "saved_<userId>", "dm_<id>", or a group id/code like "k7mq-2xpa-9tfz". */
export type Room = string;

export type RoomKind = "lounge" | "group" | "dm" | "saved";
export type MemberRole = "owner" | "admin" | "member";

export interface UserPublic {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  lastSeenAt: string;
  online?: boolean;
}

export type ChatBgPreset =
  | "default"
  | "aurora"
  | "ocean"
  | "sunset"
  | "emerald"
  | "obsidian"
  | "custom";

export interface ChatBackground {
  preset: ChatBgPreset;
  imageUrl: string | null;
  blur: number;
  dim: number;
}

export type AccountStatus = "active" | "suspended" | "banned";

export interface AuthUser extends UserPublic {
  createdAt: string;
  isAdmin: boolean;
  status: AccountStatus;
  chatBackground: ChatBackground;
}

export interface AdminUserSummary {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  status: AccountStatus;
  suspendedUntil: string | null;
  moderationReason: string;
  moderatedAt: string | null;
  createdAt: string;
  lastSeenAt: string;
  online: boolean;
  chatBackground: ChatBackground;
  counts: {
    messages: number;
    rooms: number;
    sessions: number;
  };
}

export interface AdminUserMembership {
  roomId: string;
  title: string;
  kind: RoomKind;
  role: MemberRole;
  joinedAt: string;
}

export interface AdminUserDetail extends AdminUserSummary {
  sessions: SessionInfo[];
  memberships: AdminUserMembership[];
  counts: {
    messages: number;
    rooms: number;
    sessions: number;
    reactions: number;
    bansReceived: number;
  };
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  onlineUsers: number;
  suspendedUsers: number;
  bannedUsers: number;
  adminUsers: number;
  totalMessages: number;
  totalRooms: number;
}

export interface SessionInfo {
  id: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
}

export interface PinnedMessagePreview {
  id: string;
  senderName: string;
  text: string;
  attachmentKind?: AttachmentKind;
  voice?: boolean;
}

export interface LastMessagePreview {
  id: string;
  text: string;
  senderName: string;
  createdAt: string;
  attachmentKind?: AttachmentKind;
  voice?: boolean;
}

export interface RoomInfo {
  id: Room;
  kind: RoomKind;
  title: string;
  description?: string;
  avatarUrl?: string | null;
  href: string;
  inviteCode?: string | null;
  myRole?: MemberRole;
  memberCount?: number;
  onlineCount?: number;
  pinnedMessage?: PinnedMessagePreview | null;
  peer?: UserPublic | null;
  lastMessage?: LastMessagePreview | null;
  hasPassword?: boolean;
  allowMemberAdd?: boolean;
  canAddMembers?: boolean;
  muted?: boolean;
  mutedUntil?: string | null;
  unreadCount?: number;
  /** Viewer's last read timestamp for this room (used to position unread divider & mentions). */
  pinnedAt?: string | null;
  myLastReadAt?: string | null;
  /** Ordered IDs of unread messages that explicitly @mention the current user. */
  unreadMentionIds?: string[];
  /** Client-only flag for an unsent DM that has not been persisted in the database yet. */
  isDraft?: boolean;
  /** Peer user id when isDraft is true. */
  draftPeerId?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: { id: string; name: string } | null;
}

export interface RoomJoinPreview {
  id: Room;
  title: string;
  description?: string;
  avatarUrl?: string | null;
  memberCount: number;
  hasPassword: boolean;
  inviteCode: string;
}

export const PUBLIC_LOUNGE_ID = "public";

export const BUILTIN_ROOMS = {
  public: { id: "public", kind: "lounge", title: "Gosip Lounge", href: "/chat" },
} as const satisfies Record<string, RoomInfo>;

export function isBuiltinRoom(value: string): value is keyof typeof BUILTIN_ROOMS {
  return Object.hasOwn(BUILTIN_ROOMS, value);
}

/** Unambiguous alphabet: no 0/o, 1/l/i. */
export const ROOM_CODE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const ROOM_CODE_PATTERN = /^[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}$/;
export const ROOM_ID_PATTERN = /^(?:public|[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}|(?:dm|saved|grp)_[A-Za-z0-9_-]{6,64})$/;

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
  return typeof value === "string" && ROOM_ID_PATTERN.test(value);
}

export function roomHref(roomId: string) {
  if (roomId === PUBLIC_LOUNGE_ID) return "/chat";
  return `/r/${roomId}`;
}

export const LIMITS = {
  maxUploadBytes: 500 * 1024 * 1024,
  maxAvatarBytes: 5 * 1024 * 1024,
  maxBackgroundBytes: 10 * 1024 * 1024,
  maxTextLength: 10_000,
  maxNameLength: 32,
  maxUsernameLength: 24,
  minUsernameLength: 3,
  minPasswordLength: 8,
  maxPasswordLength: 128,
  minRoomPasswordLength: 4,
  maxRoomPasswordLength: 64,
  maxBioLength: 160,
  maxRoomTitleLength: 48,
  maxRoomDescriptionLength: 240,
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
  avatarUrl?: string | null;
}

export interface Reaction {
  emoji: string;
  users: ReactionUser[];
}

export type MessageStatus = "sending" | "failed";

export interface StreamMessageCard {
  id: string;
  title: string;
  hasAudio: boolean;
  endedAt?: string | null;
  duration?: number | null;
}

export interface LiveStreamViewer {
  peerId: string;
  userId: string;
  username: string;
  name: string;
  avatarUrl: string | null;
}

export interface LiveStreamInfo {
  id: string;
  roomId: Room;
  roomTitle?: string;
  roomHref?: string;
  hostId: string;
  hostPeerId: string;
  hostName: string;
  hostUsername: string;
  hostAvatarUrl: string | null;
  title: string;
  hasAudio: boolean;
  startedAt: string;
  messageId: string;
  viewers: LiveStreamViewer[];
}

export type StreamSignalPayload =
  | { kind: "viewer-join" }
  | { kind: "viewer-leave" }
  | { kind: "offer"; sdp: { type: "offer"; sdp?: string } }
  | { kind: "answer"; sdp: { type: "answer"; sdp?: string } }
  | { kind: "ice"; candidate: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null } };

export interface ForwardedFrom {
  id?: string;
  name: string;
}

export interface Message {
  id: string;
  text: string;
  sender: {
    name: string;
    id?: string;
    username?: string;
    avatarUrl?: string | null;
  };
  createdAt: string;
  editedAt?: string | null;
  attachment?: Attachment;
  stream?: StreamMessageCard;
  replyTo?: ReplyPreview;
  forwardedFrom?: ForwardedFrom;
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
  username: string;
  name: string;
  bio?: string;
  avatarUrl: string | null;
  role: MemberRole;
  canAddMembers?: boolean;
  online: boolean;
  joinedAt: string;
  lastSeenAt: string;
  lastReadAt: string;
  owner?: boolean;
}

export interface BannedMember {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  reason: string;
  bannedAt: string;
  bannedBy?: string;
}

export interface StorageStats {
  databaseBytes: number;
  uploadsBytes: number;
  avatarsBytes: number;
  totalBytes: number;
  messageCount: number;
  fileCount: number;
  roomCount: number;
  orphanFiles: number;
  orphanBytes: number;
}

export type ServerEvent =
  | { type: "ready"; peerId: string; members: Member[]; room: RoomInfo; streams: LiveStreamInfo[] }
  | { type: "members"; members: Member[] }
  | { type: "message.created"; message: Message }
  | { type: "message.updated"; message: Message }
  | { type: "message.deleted"; id: string }
  | { type: "message.reactions"; id: string; reactions: Reaction[] }
  | { type: "room.updated"; room: RoomInfo }
  | { type: "room.deleted"; roomId: string }
  | { type: "member.kicked"; roomId: string; userId: string; banned: boolean; reason?: string }
  | { type: "streams"; streams: LiveStreamInfo[] }
  | {
      type: "stream.signal";
      streamId: string;
      fromPeerId: string;
      fromUser: { id: string; name: string; username: string; avatarUrl: string | null };
      signal: StreamSignalPayload;
    }
  | { type: "room.read"; userId: string; lastReadAt: string }
  | { type: "typing"; clientId: string; name: string; activity: Activity };

export type UserServerEvent =
  | { type: "user.ready"; userId: string }
  | { type: "inbox.message.created"; roomId: Room; room: RoomInfo; message: Message }
  | { type: "inbox.message.updated"; roomId: Room; room?: RoomInfo; message: Message }
  | { type: "inbox.message.deleted"; roomId: Room; messageId: string; lastMessage?: LastMessagePreview | null }
  | { type: "inbox.room.upsert"; room: RoomInfo; addedBy?: string; isNew?: boolean }
  | { type: "inbox.room.deleted"; roomId: Room }
  | { type: "inbox.room.removed"; roomId: Room; banned: boolean; reason?: string; roomTitle?: string }
  | { type: "inbox.room.read"; roomId: Room; lastReadAt: string }
  | { type: "inbox.room.muted"; roomId: Room; muted: boolean; mutedUntil: string | null }
  | { type: "inbox.presence"; userId: string; online: boolean; lastSeenAt: string };

export type Activity = "typing" | "recording";
