import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import ChatRoom from "@/features/chat/components/ChatRoom";
import { normalizeRoomCode, roomHref } from "@/shared/chat";
import { getRoomInfo } from "@/server/rooms";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

async function resolve(params: Props["params"]) {
  const { code: raw } = await params;
  const code = normalizeRoomCode(decodeURIComponent(raw));
  if (!code) notFound();
  if (code !== raw) redirect(roomHref(code));
  const room = await getRoomInfo(code);
  if (!room) notFound();
  return room;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const room = await resolve(params);
  return { title: room.title, robots: { index: false, follow: false } };
}

export default async function PrivateRoomPage({ params }: Props) {
  return <ChatRoom room={await resolve(params)} />;
}
