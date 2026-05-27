import { SavedDataItem } from "@/app/api/local/localHelper";
import { RiDownloadCloudFill } from "react-icons/ri";

type DownloadableContent = SavedDataItem["downloadAbleContent"];

interface DownloadLinkProps {
  downloadAbleContent: DownloadableContent;
}

const DownloadLink: React.FC<DownloadLinkProps> = ({ downloadAbleContent }) => {
  const formatSize = (bytes: number): string => {
    if (bytes === 0) return "0 B";
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(2) + " " + sizes[i];
  };

  return (
    <a
      href={downloadAbleContent?.link}
      target="_blank"
      rel="noopener noreferrer"
      className="px-3 py-1.5 font-bold bg-primarry/10 shadow-black/60 shadow-sm text-primarry border-primarry/10 border rounded-xl w-fit cursor-pointer transition-all duration-300 flex flex-row-reverse items-center gap-2 hover:opacity-50"
      download={downloadAbleContent?.filename}
    >
      <RiDownloadCloudFill className="size-5" />
      {downloadAbleContent?.fileSize && (
        <span className="text-xs ">
          ({formatSize(downloadAbleContent.fileSize)})
        </span>
      )}
    </a>
  );
};

export default DownloadLink;
