"use client";
import CancelUploadButton from "@/components/homePage/chat/chatInput/CancelUploadButton";
import ReplySection from "@/components/homePage/chat/chatInput/ReplySection";
import SelectedFilesOverview from "@/components/homePage/chat/chatInput/SelectedFilesOverview";
import UploadProgress from "@/components/homePage/chat/chatInput/UploadProgress";
import { useReplyStore } from "@/stores/reply/useReplyStore";
import { AnimatePresence, motion } from "motion/react";
import {
  Dispatch,
  FC,
  MouseEvent,
  SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { RiClipboardFill, RiCloseLine } from "react-icons/ri";
import { toast } from "react-toastify";
import ShareButton from "../buttons/ShareButton";

interface InputProps {
  inputValue: string;
  isSavingTheText: boolean;
  setInputValue: Dispatch<SetStateAction<string>>;
  handleSubmit: () => void;
  handleFileUpload?: (files?: File[]) => void;
  selectedFiles: File[];
  setSelectedFiles: Dispatch<SetStateAction<File[]>>;
  uploadProgress?: number;
  isUploading?: boolean;
  cancelUpload: () => void;
}

const MAX_HEIGHT = 200;

const Input: FC<InputProps> = ({
  inputValue,
  isSavingTheText,
  setInputValue,
  handleSubmit,
  handleFileUpload,
  uploadProgress = 0,
  selectedFiles,
  setSelectedFiles,
  isUploading = false,
  cancelUpload,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isTextAreaFocused, setIsTextAreaFocused] = useState(false);
  const [animate, setAnimate] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);
  const setTextAreaRef = useReplyStore((state) => state.setTextAreaRef);

  const handleDragEnter = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    dragCounter.current += 1;
    if (dragCounter.current === 1) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
  };

  // const handleDrop = (e: React.DragEvent) => {
  //   e.preventDefault();
  //   dragCounter.current = 0;
  //   setIsDragging(false);

  //   const droppedFile = e.dataTransfer.files?.[0];
  //   if (!droppedFile) return;
  //   if (!droppedFile) return;

  //   const MAX_SIZE = 500 * 1024 * 1024;
  //   if (droppedFile.size > MAX_SIZE) {
  //     toast.error("File too large. Max size is 500MB.");
  //     return;
  //   }

  //   setSelectedFile(droppedFile);
  // };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current = 0;
    setIsDragging(false);

    // Try to get text from different formats
    const textContent =
      e.dataTransfer.getData("text/plain") ||
      e.dataTransfer.getData("text/html") ||
      e.dataTransfer.getData("text/uri-list");

    if (textContent) {
      setInputValue((prev) => prev + textContent);
      return;
    }

    // Handle multiple dropped files
    const droppedFiles = e.dataTransfer.files;
    if (!droppedFiles || droppedFiles.length === 0) return;

    const MAX_SIZE = 500 * 1024 * 1024;
    const validFiles: File[] = [];

    for (let i = 0; i < droppedFiles.length; i++) {
      const file = droppedFiles[i];
      if (file.size > MAX_SIZE) {
        toast.error(`File "${file.name}" is too large. Max size is 500MB.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length > 0) {
      setSelectedFiles((prev) => [...prev, ...validFiles]);
    }
  };

  useEffect(() => {
    if (textareaRef.current) setTextAreaRef(textareaRef);
  }, [setTextAreaRef, textareaRef]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, MAX_HEIGHT)}px`;
    textarea.style.overflowY =
      textarea.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
  }, [inputValue]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const MAX_SIZE = 500 * 1024 * 1024;
    const validFiles: File[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > MAX_SIZE) {
        toast.error(`File "${file.name}" is too large. Max size is 500MB.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length > 0) {
      setSelectedFiles((prev) => [...prev, ...validFiles]);
    }

    e.target.value = "";
  };
  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;

    if (!items || items.length === 0) return;

    const MAX_SIZE = 500 * 1024 * 1024;
    const pastedFiles: File[] = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];

      if (item.kind === "file") {
        let file = item.getAsFile();
        if (!file) continue;

        if (file.size > MAX_SIZE) {
          toast.error(`File "${file.name}" is too large. Max size is 500MB.`);
          continue;
        }

        // Rename pasted screenshot files
        if (file.name === "image.png") {
          file = new File(
            [file], // keep original file data
            `Pasted-image-${Date.now()}.png`, // new filename
            {
              type: file.type,
              lastModified: file.lastModified,
            },
          );
        }

        pastedFiles.push(file);
      }
    }

    if (pastedFiles.length > 0) {
      setSelectedFiles((prev) => [...prev, ...pastedFiles]);
      e.preventDefault();
    }
  };

  return (
    <div
      onClick={() => textareaRef.current?.focus()}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onPaste={handlePaste}
      className={`
        relative
        grow sm:max-w-175 h-fit 
        flex flex-col 
        gap-1
        cursor-text
        transition-all duration-300
        bg-linear-90
        from-primarry/5
        to-primarry/10  
        rounded-2xl 
        border-primarry 
        ${isDragging ? "border-blue-500! border-dashed border-2 bg-blue-500/20" : "border-2 border-transparent!"}
        ${isTextAreaFocused ? " shadow-primarry/20" : ""}
        backdrop-blur-sm 
        shadow-[0px_0px_10px_1px]
        shadow-black/50
        `}
    >
      {isDragging && (
        <>
          <div className="absolute  top-1 left-1 right-1 blur-2xl bg-blue-500/50 rounded-2xl bottom-1 z-1000 pointer-events-none"></div>
          <div className="absolute top-1/2 left-1/2 font-bold border p-4 border-dashed   rounded-xl -translate-1/2 z-1100 pointer-events-none">
            Drop here
          </div>
        </>
      )}

      <ReplySection />

      <AnimatePresence>
        <CancelUploadButton
          isUploading={isUploading}
          cancelUpload={cancelUpload}
        />
      </AnimatePresence>

      <UploadProgress
        isUploading={isUploading}
        uploadProgress={uploadProgress}
      />
      <div
        className={`flex  justify-center items-start ${selectedFiles.length > 0 ? "flex-col " : " "}`}
      >
        <motion.div
          layout
          className={`my-2 pt-1 pl-2 ${selectedFiles.length > 0 && "w-full"}`}
        >
          <SelectedFilesOverview
            selectedFiles={selectedFiles}
            isUploading={isUploading}
            setSelectedFiles={setSelectedFiles}
            fileInputRef={fileInputRef}
          />
        </motion.div>

        <textarea
          dir="auto"
          onFocus={() => setIsTextAreaFocused(true)}
          onBlur={() => setIsTextAreaFocused(false)}
          ref={textareaRef}
          disabled={isSavingTheText || isUploading}
          value={inputValue}
          onKeyDown={(e) => {
            if (!inputValue.trim() && selectedFiles.length === 0) return;
            if (e.key === "Enter" && e.ctrlKey) {
              e.preventDefault();
              if (selectedFiles.length > 0 && handleFileUpload) {
                handleFileUpload(selectedFiles);
              } else {
                handleSubmit();
              }
              setIsTextAreaFocused(false);
            }
          }}
          onChange={(e) => {
            setInputValue(e.target.value);
          }}
          placeholder="Say Something..."
          name="textInput"
          id="textInput"
          rows={1}
          className="
        w-full h-full
        py-3 px-4
        outline-none
        font-bold text-primarry 
        placeholder:font-bold placeholder:text-primarry/60 placeholder:transition-all placeholder:duration-300
        focus:text-primarry focus:placeholder:text-primarry/50 
        shadoswS-[0px_0px_10px,inset_0_0_6px]
        transition-all duration-300
        resize-none
        
        "
        />
      </div>
      <div className="grow flex items-center justify-between m-2 ">
        <div className="ml-3 flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={onFileChange}
          />
          {inputValue.length > 0 ? (
            <button
              onClick={() => {
                setAnimate((prev) => !prev);
                setInputValue("");
              }}
            >
              <RiCloseLine
                className={`text-primarry  hover:scale-105 size-7 transition-all duration-200 ${animate ? "rotate-180" : "rotate-0"}`}
              />
            </button>
          ) : (
            <button>
              <RiClipboardFill
                onClick={async () => {
                  const clipboard = await navigator.clipboard.readText();
                  if (clipboard.trim().length > 0) setInputValue(clipboard);
                }}
                className={`text-primarry hover:scale-105 size-7  transition-all duration-200 `}
              />
            </button>
          )}
        </div>
        <ShareButton
          rounded
          handleClick={(e: MouseEvent) => {
            e.stopPropagation();
            if (selectedFiles.length > 0 && handleFileUpload) {
              handleFileUpload(selectedFiles);
            } else {
              if (!inputValue.trim()) return;
              handleSubmit();
            }
          }}
          isSavingTheText={isSavingTheText || isUploading}
        />
      </div>
    </div>
  );
};

export default Input;
