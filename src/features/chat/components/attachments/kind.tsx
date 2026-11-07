import { FileText, Image as ImageIcon, Mic, Video } from "lucide-react";
import type { AttachmentKind } from "@/shared/chat";

export const KIND_LABEL: Record<AttachmentKind, string> = {
  image: "Photo",
  video: "Video",
  audio: "Audio",
  file: "File",
};

export function KindIcon({ kind, className }: { kind: AttachmentKind; className?: string }) {
  const Icon = { image: ImageIcon, video: Video, audio: Mic, file: FileText }[kind];
  return <Icon className={className} aria-hidden />;
}
