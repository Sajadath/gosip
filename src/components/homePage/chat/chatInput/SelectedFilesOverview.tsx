import { motion } from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { RiAttachment2, RiCloseCircleFill } from "react-icons/ri";

type SelectedFilesOverviewProps = {
  selectedFiles: File[];
  isUploading: boolean;
  setSelectedFiles: Dispatch<SetStateAction<File[]>>;
  fileInputRef: RefObject<HTMLInputElement | null>;
};

const SelectedFilesOverview = ({
  selectedFiles,
  isUploading,
  setSelectedFiles,
  fileInputRef,
}: SelectedFilesOverviewProps) => {
  const [showMoreFiles, setShowMoreFiles] = useState(false);
  const sliceCount = 1;
  const visibleFiles = selectedFiles.slice(0, sliceCount);
  const overflowFiles = selectedFiles.slice(sliceCount);
  const remainingCount = overflowFiles.length;
  const toolTipRef = useRef<HTMLDivElement>(null);

  function handleClickOutside(event: MouseEvent) {
    if (
      !toolTipRef.current ||
      toolTipRef.current.contains(event.target as Node)
    )
      return;

    setShowMoreFiles(false);
  }

  useEffect(() => {
    if (!toolTipRef) return;
    if (showMoreFiles) window.addEventListener("click", handleClickOutside);

    return () => {
      window.removeEventListener("click", handleClickOutside);
    };
  }, [showMoreFiles]);

  return selectedFiles.length > 0 ? (
    <div className="flex flex-col gap-2 w-full cursor-auto">
      <div className="flex flex-col-reverse flex-wrap items-start gap-2 w-full">
        {visibleFiles.map((file, index) => (
          <div
            key={`${file.name}-${index}`}
            onClick={(e) => e.stopPropagation()}
            className="group flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2 transition-shadow duration-200 hover:shadow-[0_12px_30px_rgba(15,23,42,0.35)]"
          >
            <span
              className={`text-primarry/90 text-xs font-semibold w-40 truncate ${isUploading ? "text-secondary animate-pulse" : ""}`}
              title={file.name}
            >
              {file.name}
            </span>
            <button
              type="button"
              disabled={isUploading}
              className="rounded-full p-1 text-primarry transition-transform duration-200 hover:scale-110 disabled:opacity-45 disabled:cursor-not-allowed"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              aria-label={`Remove ${file.name}`}
            >
              <RiCloseCircleFill className="size-5" />
            </button>
          </div>
        ))}

        {remainingCount > 0 ? (
          <div className="relative ">
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMoreFiles((prev) => !prev);
                }}
                type="button"
                className="flex  items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-all duration-200 hover:border-slate-500 hover:bg-slate-800"
                aria-label={`${remainingCount} more files`}
              >
                <span>+{remainingCount}</span>
                <span className="text-slate-400">more</span>
              </button>
            </div>

            {showMoreFiles && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                ref={toolTipRef}
                onClick={(e) => e.stopPropagation()}
                className="absolute left-2 bottom-full z-20 mb-2  w-64  rounded-2xl border border-slate-700 bg-slate-950 p-3 text-xs shadow-[0_20px_60px_rgba(0,0,0,0.4)] "
              >
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  <button
                    className="w-full py-2 border rounded-md mb-2 hover:bg-transparent text-black bg-primarry hover:text-primarry transition-all duration-300"
                    onClick={() => {
                      setSelectedFiles((prev) => prev.slice(0, sliceCount));
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                  >
                    <span>Remove List</span>
                  </button>
                  {overflowFiles.map((file, overflowIndex) => (
                    <div
                      key={`${file.name}-overflow-${overflowIndex}`}
                      className="flex items-center justify-between gap-2 rounded-xl bg-slate-900 px-3 py-2"
                    >
                      <span
                        className="truncate text-slate-200"
                        title={file.name}
                      >
                        {file.name}
                      </span>
                      <button
                        type="button"
                        disabled={isUploading}
                        className="rounded-full p-1 text-primarry transition-transform duration-200 hover:scale-110 disabled:opacity-45 disabled:cursor-not-allowed"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFiles((prev) =>
                            prev.filter(
                              (_, i) => i !== sliceCount + overflowIndex,
                            ),
                          );
                          if (fileInputRef.current)
                            fileInputRef.current.value = "";
                        }}
                        aria-label={`Remove ${file.name}`}
                      >
                        <RiCloseCircleFill className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  ) : (
    <button
      onClick={(e) => {
        e.stopPropagation();
        fileInputRef.current?.click();
      }}
      title="Attach file"
      className="text-primarry hover:scale-105 size-7 transition-all duration-200"
    >
      <RiAttachment2 size={28} className=" text-white" />
    </button>
  );
};

export default SelectedFilesOverview;
