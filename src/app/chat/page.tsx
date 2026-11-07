import type { Metadata } from "next";
import ChatRoom from "@/features/chat/components/ChatRoom";
import { BUILTIN_ROOMS } from "@/shared/chat";

export const metadata: Metadata = { title: "Lounge" };

export default function ChatPage() {
  return <ChatRoom room={BUILTIN_ROOMS.public} />;
}
