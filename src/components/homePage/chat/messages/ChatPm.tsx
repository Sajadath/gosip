"use client";
import { SavedDataItem } from "@/app/api/local/localHelper";
import { fileType } from "@/lib/helperFn";
import { useScrollToStore } from "@/stores/reply/useScrollToStore";
import { AnimatePresence, motion } from "motion/react";
import { memo, useEffect, useRef, useState } from "react";
import ChatAudioPlayer from "./ChatAudioPlayer";
import ChatImage from "./ChatImage";
import ChatMessage from "./ChatMessage";
import ChatMessageFooter from "./ChatMessageFooter";
import ChatMessageHeader from "./ChatMessageHeader";
import ChatVideoPlayer from "./ChatVideoPlayer";
import DeleteMessageButton from "./DeleteMessageButton";
import FileNameLabel from "./FileNameLabel";
import ReplyButton from "./ReplyButton";

type ChatPmProps = {
  clientName: string;
  date: string;
  messagerName: string;
  itemValue: string;
  isDeletingTheText: boolean;
  itemId: string;
  handleDelete: (id: string) => void;
  downloadAbleContent?: { link: string; filename: string } | null;
  isDragScroll?: boolean;
  replyToMessage: SavedDataItem["replyTo"];
};

function ChatPm({
  clientName,
  date,
  messagerName,
  itemValue,
  isDeletingTheText,
  itemId,
  handleDelete,
  downloadAbleContent,
  isDragScroll,
  replyToMessage,
}: ChatPmProps) {
  const [isCoppied, setIsCoppied] = useState(false);
  const [isDeletingThisOne, setIsDeletingThisOne] = useState(false);
  const pmCotainerRef = useRef<HTMLDivElement | null>(null);
  const { scrollMessageId, setScrollMessageId } = useScrollToStore(
    (state) => state,
  );
  const uploadedFileType = fileType(downloadAbleContent?.filename || "");
  const imgSrc = `${downloadAbleContent?.link}`;
  const isMessageMine = messagerName === clientName;
  const scrollToThisMessage = scrollMessageId === itemId;

  const copyToClipboard = async (copyLink: string) => {
    try {
      await navigator.clipboard.writeText(copyLink);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (!scrollMessageId || !pmCotainerRef.current) return;
    if (scrollToThisMessage) {
      // Use requestAnimationFrame to avoid blocking the main thread
      requestAnimationFrame(() => {
        pmCotainerRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
          inline: "start",
        });
      });
    }
  }, [scrollToThisMessage]);

  useEffect(() => {
    if (scrollToThisMessage) {
      const unSetScrollMessageIdTimer = setTimeout(() => {
        setScrollMessageId(undefined);
      }, 1500);
      return () => clearTimeout(unSetScrollMessageIdTimer);
    }
  }, [scrollToThisMessage]);

  return (
    <motion.div
      ref={pmCotainerRef}
      layout
      initial={{ opacity: 0, translateX: isMessageMine ? 100 : -100 }}
      animate={{ translateX: 0, opacity: 1 }}
      exit={{ translateX: isMessageMine ? 100 : -100, opacity: 0 }}
      className={`w-full flex relative ${isMessageMine ? "justify-end" : "justify-start"} ${isDragScroll ? "pointer-events-none" : "pointer-events-auto"} `}
    >
      <AnimatePresence>
        {scrollToThisMessage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="bg-primarry/10 absolute top-0 bottom-0 left-0 right-0"
          />
        )}
      </AnimatePresence>
      <div
        className={`flex px-2 pb-3 pt-1 max-w-[80%] relative my-3  bg-linear-to-tl bg-pm-background flex-col gap-2 transition-all duration-500 shadow-transparent rounded-t-3xl ${isMessageMine ? "rounded-bl-3xl" : "  rounded-br-3xl"} `}
      >
        <div className="">
          <ChatMessageHeader
            replyToMessage={replyToMessage}
            isCoppied={isCoppied}
            messagerName={messagerName}
          />
        </div>

        {itemValue && (
          <ChatMessage
            isImage={uploadedFileType === "img"}
            message={itemValue}
          />
        )}

        {!!downloadAbleContent && (
          <>
            {uploadedFileType === "img" && (
              <ChatImage
                imgAlt={downloadAbleContent.filename}
                fileName={downloadAbleContent.filename}
                imgSrc={imgSrc}
              />
            )}
            {uploadedFileType === "audio" && (
              <ChatAudioPlayer
                fileName={downloadAbleContent.filename}
                src={downloadAbleContent.link}
              />
            )}

            {uploadedFileType === "video" && (
              <ChatVideoPlayer src={downloadAbleContent.link} />
            )}
            {uploadedFileType === "unknown" && (
              <FileNameLabel fileName={downloadAbleContent.filename} />
            )}
          </>
        )}

        <ChatMessageFooter
          copyToClipboard={copyToClipboard}
          isCoppied={isCoppied}
          itemValue={itemValue}
          setIsCoppied={setIsCoppied}
          downloadAbleContent={downloadAbleContent}
          date={date}
        />

        <div
          className={`absolute bottom-0 ${isMessageMine ? "left-full" : "-rotate-90 right-full"} right-full w-3 h-3 bg-pm-background  [clip-path:polygon(0_0,100%_100%,0_100%)]`}
        />
        <div
          className={`absolute bottom-0 ${isMessageMine ? "right-[calc(100%+6px)]" : "left-[calc(100%+6px)]"} flex flex-col gap-2`}
        >
          <ReplyButton
            isMessageMine={isMessageMine}
            isDeletingTheText={isDeletingTheText}
            replyObject={{
              id: itemId,
              name: messagerName,
              chatMessage: itemValue || undefined,
              downloadAbleContentLink: downloadAbleContent?.link || undefined,
            }}
          />
          <DeleteMessageButton
            handleDelete={handleDelete}
            isDeletingTheText={isDeletingTheText}
            isDeletingThisOne={isDeletingThisOne}
            itemId={itemId}
            setIsDeletingThisOne={setIsDeletingThisOne}
          />
        </div>
      </div>
    </motion.div>
  );
}

export default memo(ChatPm);
