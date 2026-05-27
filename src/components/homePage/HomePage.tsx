"use client";

import type { DataBaseEnvironment } from "@/app/page";
import ChatPm from "@/components/homePage/chat/messages/ChatPm";
import Loading from "@/components/ui/loaders/Loading";
import DragDrop from "@/components/ui/ReadyContainer/DragDrop";
import Empty from "@/components/ui/ReadyContainer/Empty";
import ErrorContainer from "@/components/ui/ReadyContainer/Error";
import useChat from "@/hooks/chat/useChat";
import { useChatPagination } from "@/hooks/chat/UseChatPagination";
import useInputResizeScroll from "@/hooks/chat/useInputResizeScroll";
import useRemainingFromBottom from "@/hooks/scrolls/useRemainingFromBottom";
import useInputHeight from "@/hooks/useInputHeight";
import { useAudioManager } from "@/stores/audio/useAudioManager";
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import ChatInput from "./chat/chatInput/ChatInput";
import GlobalAudioPlayer from "./chat/messages/GlobalAudioPlayer";

export default function HomePage({
  dbEnvironment,
  name,
  pv,
}: {
  dbEnvironment: DataBaseEnvironment;
  name: string;
  pv?: boolean;
}) {
  const showGlobalAudioLayer = useAudioManager(
    (state) => state.showGlobalAudioLayer,
  );

  const [input, setInput] = useState("");
  const [fetchTry, setFetchTry] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [newMessageSent, setNewMessageSent] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const contentContainerRef = useRef<HTMLDivElement>(null);
  const inputSectionRef = useRef<HTMLDivElement>(null);
  const lastMessageRef = useRef<HTMLDivElement>(null);
  const dragCounter = useRef(0);

  const showScrollButton = useRemainingFromBottom(contentContainerRef);
  const inputHeight = useInputHeight({ refObj: inputSectionRef });

  const scrollToLastMessage = useCallback(
    (behavior: "auto" | "instant" | "smooth") => {
      if (contentContainerRef.current) {
        contentContainerRef.current.scrollTo({
          top: contentContainerRef.current.scrollHeight,
          behavior,
        });
      }
    },
    [],
  );

  useInputResizeScroll({
    inputHeight: inputHeight || 0,
    isScrolledToBottom: !showScrollButton,
    scrollToLastMessage,
  });

  // const { isDragging: isDragingContainer } = useDragScroll(contentContainerRef);
  const {
    data,
    // sortedData,
    error,
    isLoadingTexts,
    deleteTextInServer,
    isDeletingTheText,
    isFetching,
    uploadMutate,
    saveTextInServerMutate,
    isSavingTheText,
    cancelUpload,
  } = useChat({
    dbEnvironment,
    input,
    senderName: name,
    selectedFiles,
    setFetchTry,
    setInput,
    setIsUploading,
    setNewMessageSent,
    setSelectedFiles,
    setUploadProgress,
    pv,
  });

  const { visibleData } = useChatPagination({
    data: data || [],
    step: 15,
    containerRef: contentContainerRef,
  });

  useEffect(() => {
    if (fetchTry === 1) scrollToLastMessage("instant");
  }, [fetchTry, scrollToLastMessage]);

  useEffect(() => {
    const newSendMessageEffect = () => {
      scrollToLastMessage("smooth");
      setNewMessageSent(false);
    };

    if (newMessageSent) {
      newSendMessageEffect();
    }
    if (!showScrollButton) {
      scrollToLastMessage("smooth");
    }
  }, [data, newMessageSent, showScrollButton, scrollToLastMessage]);

  const handleUpload = async (files?: File[]) => {
    if (!files || files.length === 0) return;

    // Upload each file sequentially
    let uploadedCount = 0;

    const uploadNext = async () => {
      if (uploadedCount >= files.length) return;

      const file = files[uploadedCount];
      uploadedCount++;

      uploadMutate(
        {
          file,
          text: input.trim(),
          onProgress: (p: number) => setUploadProgress(p),
        },
        {
          onSuccess: () => {
            // Upload next file after current one succeeds
            if (!showScrollButton) scrollToLastMessage("instant");
            if (uploadedCount < files.length) {
              uploadNext();
            }
          },
          onError: () => {
            // Stop uploading on error, but allow retrying remaining files
            setIsUploading(false);
          },
        },
      );
    };

    await uploadNext();
  };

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

  return (
    <>
      <AnimatePresence>
        {showGlobalAudioLayer && <GlobalAudioPlayer />}
      </AnimatePresence>
      <main
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDrop={(e) => {
          e.preventDefault();
          dragCounter.current = 0;
          setIsDragging(false);

          const droppedFiles = e.dataTransfer.files;
          if (!droppedFiles || droppedFiles.length === 0) return;

          const MAX_SIZE = 500 * 1024 * 1024;
          const validFiles: File[] = [];

          for (let i = 0; i < droppedFiles.length; i++) {
            const file = droppedFiles[i];
            if (file.size > MAX_SIZE) {
              toast.error(
                `File "${file.name}" is too large. Max size is 500MB.`,
              );
              continue;
            }
            validFiles.push(file);
          }

          if (validFiles.length > 0) {
            setSelectedFiles((prev) => [...prev, ...validFiles]);
          }
        }}
        className="flex relative flex-col selection:bg-primarry  selection:text-black h-dvh"
      >
        {isDragging && <DragDrop />}
        <div
          style={{ paddingBottom: `${(inputHeight || 40) + 10}px` }}
          ref={contentContainerRef}
          className="flex grow flex-col w-full mx-auto overflow-auto px-4 pt-2 max-w-175 items-start "
        >
          {error && <ErrorContainer errorMessage={error.message} />}

          {isLoadingTexts ? (
            <Loading />
          ) : data && data.length > 0 ? (
            visibleData.map((item) => (
              <ChatPm
                clientName={name}
                date={item.date}
                messagerName={item.name}
                handleDelete={deleteTextInServer}
                isDeletingTheText={isDeletingTheText}
                key={item.id}
                itemId={item.id}
                itemValue={item.value}
                downloadAbleContent={item.downloadAbleContent}
                // isDragScroll={isDragingContainer}
                replyToMessage={item.replyTo}
              />
            ))
          ) : (
            !error && (
              <Empty message="There are no saved data! Start by sharing something from bottom" />
            )
          )}

          {isFetching && dbEnvironment === "db" && !isLoadingTexts && (
            <Loading />
          )}
          <div ref={lastMessageRef} className="invisible h-1 w-10 mt-0" />
        </div>
      </main>

      <ChatInput
        inputSectionRef={inputSectionRef}
        showScrollButton={showScrollButton}
        scrollToLastMessage={scrollToLastMessage}
        selectedFiles={selectedFiles}
        setSelectedFiles={setSelectedFiles}
        isUploading={isUploading}
        uploadProgress={uploadProgress}
        handleUpload={handleUpload}
        input={input}
        setInput={setInput}
        saveTextInServerMutate={saveTextInServerMutate}
        isSavingTheText={isSavingTheText}
        cancelUpload={cancelUpload}
      />
    </>
  );
}
