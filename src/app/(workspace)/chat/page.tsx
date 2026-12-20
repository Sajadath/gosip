import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ChatRoom from "@/features/chat/components/ChatRoom";
import { PUBLIC_LOUNGE_ID, type RoomInfo } from "@/shared/chat";
import { getSession } from "@/server/auth";
import { ensureSavedRoom, requireRoomAccess } from "@/server/rooms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gosip Lounge" };

export default async function ChatPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/auth?next=/chat");

  let roomInfo: RoomInfo | null = null;
  try {
    const access = await requireRoomAccess(PUBLIC_LOUNGE_ID, ctx.user.id);
    roomInfo = access.info;
  } catch {
    roomInfo = null;
  }

  if (!roomInfo) {
    const saved = await ensureSavedRoom(ctx.user.id);
    redirect(saved.href);
  }

  return <ChatRoom room={roomInfo} />;
}
