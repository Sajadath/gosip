import { SavedDataItem } from "@/app/api/local/localHelper";
import ReplyToHeader from "./ReplyToHeader";

function ChatMessageHeader({
  messagerName,
  isCoppied,
  replyToMessage,
}: {
  messagerName: string;
  isCoppied: boolean;
  replyToMessage: SavedDataItem["replyTo"];
}) {
  return (
    <div>
      <div className="px-3 py-1 flex flex-col gap-2 shrink w-full">
        <div className=" mt-1 text-secondary w-fit  rounded-lg font-bold text-xs">
          {messagerName?.trim() || "UNKNOWN"}
        </div>
        {replyToMessage && <ReplyToHeader replyToMessage={replyToMessage} />}
      </div>
      <span
        className={` transition-all duration-500 origin-top ${isCoppied ? "scale-y-100" : "scale-y-0"} absolute top-0 left-1/3 right-1/3 rounded-b-xl h-px bg-linear-to-r from-transparent via-primarry to-transparent `}
      />
    </div>
  );
}

export default ChatMessageHeader;
