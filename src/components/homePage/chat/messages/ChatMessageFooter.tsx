import DownloadLink from "@/components/ui/buttons/DownloadLink";
import { Dispatch, SetStateAction } from "react";
import CopyButton from "./CopyButton";
import DateLabel from "./DateLabel";
import { SavedDataItem } from "@/app/api/local/localHelper";

function ChatMessageFooter({
  downloadAbleContent,
  copyToClipboard,
  isCoppied,
  itemValue,
  setIsCoppied,
  date,
}: {
  downloadAbleContent?: SavedDataItem["downloadAbleContent"] | null;
  copyToClipboard: (copyLink: string) => Promise<void>;
  isCoppied: boolean;
  itemValue: string;
  setIsCoppied: Dispatch<SetStateAction<boolean>>;
  date: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 mt-1">
      {downloadAbleContent ? (
        downloadAbleContent?.link && (
          <DownloadLink downloadAbleContent={downloadAbleContent} />
        )
      ) : (
        <div className="flex items-center gap-2">
          <CopyButton
            copyToClipboard={copyToClipboard}
            isCoppied={isCoppied}
            itemValue={itemValue}
            setIsCoppied={setIsCoppied}
          />
        </div>
      )}
      {date && <DateLabel date={date} />}
    </div>
  );
}

export default ChatMessageFooter;
