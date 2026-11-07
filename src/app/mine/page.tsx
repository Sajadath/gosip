import type { Metadata } from "next";
import ChatRoom from "@/features/chat/components/ChatRoom";
import { BUILTIN_ROOMS } from "@/shared/chat";

export const metadata: Metadata = {
  title: "Private space",
  robots: { index: false, follow: false },
};

export default function PrivateChatPage() {
  return <ChatRoom room={BUILTIN_ROOMS.private} />;
}
