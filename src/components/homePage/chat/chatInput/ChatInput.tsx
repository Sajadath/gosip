"use client";

import Button from "@/components/ui/buttons/Button";
import Input from "@/components/ui/inputs/Input";
import { AnimatePresence, motion } from "motion/react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { RiArrowDownLine } from "react-icons/ri";

type ChatInputProps = {
  inputSectionRef: RefObject<HTMLDivElement | null>;
  showScrollButton: boolean;
  scrollToLastMessage: (behavior: "auto" | "instant" | "smooth") => void;
  selectedFiles: File[];
  setSelectedFiles: Dispatch<SetStateAction<File[]>>;
  isUploading: boolean;
  uploadProgress: number;
  handleUpload: (files?: File[]) => void;
  input: string;
  setInput: Dispatch<SetStateAction<string>>;
  saveTextInServerMutate: () => void;
  isSavingTheText: boolean;
  cancelUpload: () => void;
};

function ChatInput({
  inputSectionRef,
  showScrollButton,
  scrollToLastMessage,
  selectedFiles,
  setSelectedFiles,
  isUploading,
  uploadProgress,
  handleUpload,
  input,
  setInput,
  saveTextInServerMutate,
  isSavingTheText,
  cancelUpload,
}: ChatInputProps) {
  return (
    <div
      ref={inputSectionRef}
      className="flex p-3 rounded-2xl fixed bottom-0 left-0  flex-col sm:flex-row items-stretch sm:items-center justify-center w-full pb-3 pt-1 gap-4 z-11 "
    >
      <span className="bg-linear-to-b from-transparent to-black/45 backdrop-blur-[3px] absolute top-3/5 bottom-0 left-0 right-0" />

      {showScrollButton && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          className="w-fit absolute bottom-[110%] right-1/2 translate-x-1/2 "
        >
          <Button
            onClick={() => {
              scrollToLastMessage("smooth");
            }}
            className="w-fit bg-primarry/10! hover:bg-primarry!  rounded-full! p-2!"
          >
            <RiArrowDownLine className="size-5" />
          </Button>
        </motion.div>
      )}

      <Input
        selectedFiles={selectedFiles}
        setSelectedFiles={setSelectedFiles}
        isSavingTheText={isSavingTheText}
        handleSubmit={saveTextInServerMutate}
        inputValue={input}
        cancelUpload={cancelUpload}
        setInputValue={setInput}
        handleFileUpload={handleUpload}
        uploadProgress={uploadProgress}
        isUploading={isUploading}
      />
    </div>
  );
}

export default ChatInput;
