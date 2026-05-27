"use client";

import { ReplyObject, useReplyStore } from "@/stores/reply/useReplyStore";
import { LucideReply } from "lucide-react";

function ReplyButton({
  isDeletingTheText,
  isMessageMine,
  replyObject,
}: {
  isDeletingTheText: boolean;
  isMessageMine: boolean;
  replyObject: ReplyObject;
}) {
  const setReplyTo = useReplyStore((state) => state.setReplyTo);
  const textAreaRef = useReplyStore((state) => state.textAreaRef);
  return (
    <button
      disabled={isDeletingTheText}
      onClick={() => {
        setReplyTo(true, replyObject);
        if (textAreaRef?.current) {
          textAreaRef.current.focus();
        }
      }}
      className={`${isMessageMine ? "rotate-180" : ""} bg-transparent border-pm-background border-2  rounded-full p-2  cursor-pointer hover:scale-120 transition-all duration-300 text-primarry hover:text-secondary`}
    >
      <LucideReply size={16} />
    </button>
  );
}

export default ReplyButton;
