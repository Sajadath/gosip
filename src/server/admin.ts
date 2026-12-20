import type { User } from "@prisma/client";
import type { AdminUserSummary } from "@/shared/chat";
import { effectiveAccountStatus } from "./auth";
import { avatarUrl } from "./config";
import { isUserOnline } from "./realtime";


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

    counts: {
      messages: user._count.messages,
      rooms: user._count.memberships,
      sessions: user._count.sessions,
    },
  };
}
