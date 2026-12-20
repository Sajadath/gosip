import type { ReactNode } from "react";
import { ChatWorkspaceShell } from "@/features/chat/components/ChatRoom";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <ChatWorkspaceShell>{children}</ChatWorkspaceShell>;
}
