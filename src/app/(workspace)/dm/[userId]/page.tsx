import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import ChatRoom from "@/features/chat/components/ChatRoom";
import type { RoomInfo } from "@/shared/chat";
import { getSession, toPublicUser } from "@/server/auth";
import { ensureDbReady, prisma } from "@/server/db";
import { isUserOnline } from "@/server/realtime";
import { ensureSavedRoom, findExistingDm } from "@/server/rooms";

type Props = { params: Promise<{ userId: string }> };

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Direct message",
  robots: { index: false, follow: false },
};

export default async function DraftDmPage({ params }: Props) {
  const { userId } = await params;
  const ctx = await getSession();
  if (!ctx) {
    redirect(`/auth?next=${encodeURIComponent(`/dm/${userId}`)}`);
  }

  if (userId === ctx.user.id) {
    const saved = await ensureSavedRoom(ctx.user.id);
    redirect(saved.href);
  }

  await ensureDbReady();
  const existing = await findExistingDm(ctx.user.id, userId);
  if (existing) {
    redirect(existing.href);
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) notFound();

  const peer = toPublicUser(target, isUserOnline(target.id));
  const draftRoom: RoomInfo = {
    id: `draft_dm_${target.id}`,
    kind: "dm",
    title: peer.displayName,
    description: peer.bio,
    avatarUrl: peer.avatarUrl,
    href: `/dm/${target.id}`,
    peer,
    memberCount: 2,
    isDraft: true,
    draftPeerId: target.id,
    muted: false,
    unreadCount: 0,
  };

  return <ChatRoom room={draftRoom} />;
}
