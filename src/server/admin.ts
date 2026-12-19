import type { User } from "@prisma/client";
import type { AdminUserSummary, ChatBgPreset } from "@/shared/chat";
import { effectiveAccountStatus } from "./auth";
import { avatarUrl, backgroundUrl } from "./config";
import { isUserOnline } from "./realtime";

const VALID_BG_PRESETS = new Set<ChatBgPreset>([
  "default",
  "aurora",
  "ocean",
  "sunset",
  "emerald",
  "obsidian",
  "custom",
]);

export function toAdminUserSummary(
  user: User & {
    _count: {
      messages: number;
      memberships: number;
      sessions: number;
    };
  },
): AdminUserSummary {
  const { status } = effectiveAccountStatus(user);
  const imageUrl = backgroundUrl(user.chatBgPath);
  const rawPreset = (user.chatBgPreset ?? "default") as ChatBgPreset;
  const preset: ChatBgPreset = VALID_BG_PRESETS.has(rawPreset) ? rawPreset : "default";

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    avatarUrl: avatarUrl(user.avatarPath),
    isAdmin: user.isAdmin,
    status,
    suspendedUntil: status === "suspended" && user.suspendedUntil ? user.suspendedUntil.toISOString() : null,
    moderationReason: status === "active" ? "" : user.moderationReason,
    moderatedAt: status === "active" || !user.moderatedAt ? null : user.moderatedAt.toISOString(),
    createdAt: user.createdAt.toISOString(),
    lastSeenAt: user.lastSeenAt.toISOString(),
    online: isUserOnline(user.id),
    chatBackground: {
      preset: preset === "custom" && !imageUrl ? "default" : preset,
      imageUrl,
      blur: Math.max(0, Math.min(20, user.chatBgBlur ?? 0)),
      dim: Math.max(0, Math.min(80, user.chatBgDim ?? 25)),
    },
    counts: {
      messages: user._count.messages,
      rooms: user._count.memberships,
      sessions: user._count.sessions,
    },
  };
}
