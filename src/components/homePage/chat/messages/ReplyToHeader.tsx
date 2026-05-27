import { SavedDataItem } from "@/app/api/local/localHelper";
import { fileType } from "@/lib/helperFn";
import { useScrollToStore } from "@/stores/reply/useScrollToStore";
import Image from "next/image";
import { RiFile2Fill, RiVideoLine, RiVoiceAiLine } from "react-icons/ri";

function ReplyToHeader({
  replyToMessage,
}: {
  replyToMessage: SavedDataItem["replyTo"];
}) {
  const setScrollMessageId = useScrollToStore(
    (state) => state.setScrollMessageId,
  );

  if (!replyToMessage) return;

  const uploadedFileType =
    replyToMessage.downloadAbleContentLink &&
    fileType(replyToMessage.downloadAbleContentLink || "");
  return (
    <div
      onClick={() => {
        setScrollMessageId(replyToMessage.id || undefined);
      }}
      className="flex flex-col gap-1 text-xs bg-primarry/10 py-1 px-2 border-l-2 border-primarry rounded-[3px] text-primarry cursor-pointer"
    >
      <div className="font-bold"> {replyToMessage.name}</div>
      <div className="flex gap-1 items-center min-w-0">
        {uploadedFileType === "img" && (
          <Image
            width={24}
            height={24}
            objectFit="cover"
            className="rounded-sm w-6 h-6 object-cover shrink-0"
            alt={`reply from ${replyToMessage.name}`}
            src={`${replyToMessage.downloadAbleContentLink}`}
          />
        )}
        {uploadedFileType === "audio" && (
          <div className="font-bold">
            <RiVoiceAiLine size={24} />
          </div>
        )}

        {uploadedFileType === "video" && (
          <div className="font-bold">
            <RiVideoLine size={24} />
          </div>
        )}
        {uploadedFileType === "unknown" && (
          <div className="font-bold">
            <RiFile2Fill size={24} />
          </div>
        )}

        <div className="truncate flex-1 min-w-0">
          {replyToMessage.chatMessage?.slice(0, 20)}
        </div>
      </div>
    </div>
  );
}

export default ReplyToHeader;
