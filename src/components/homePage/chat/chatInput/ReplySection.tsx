import { useReplyStore } from "@/stores/reply/useReplyStore";
import { LucideReply } from "lucide-react";
import { RiCloseLine } from "react-icons/ri";

const ReplySection = () => {
  const { isReplying, replyObject, setReplyTo } = useReplyStore(
    (state) => state,
  );
  return (
    isReplying && (
      <div
        onClick={(e) => {
          e.stopPropagation();
        }}
        className="p-2 overflow-hidden text-secondary rounded-md  flex items-center justify-between cursor-auto"
      >
        <div className="flex items-center justify-center gap-2">
          <LucideReply size={20} />
          <div className="animate-pulse">Replying to {replyObject?.name}</div>
        </div>
        <button
          onClick={() => setReplyTo(false, undefined)}
          className="rounded-full! cursor-pointer p-1! text-primarry/60"
        >
          <RiCloseLine size={20} />
        </button>
      </div>
    )
  );
};

export default ReplySection;
