"use client";

import {
  AlertCircle,
  Check,
  Clock3,
  MoreHorizontal,
  Reply,
  SmilePlus,
} from "lucide-react";
import {
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import { memo, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { IconButton } from "@/components/ui/IconButton";
import { vibrate } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import {
  formatDayLabel,
  formatTime,
  isEmojiOnly,
  senderColor,
} from "@/lib/format";
import type { Message, Room } from "@/shared/chat";
import { useComposer } from "../stores/composer";
import { useLightbox } from "../stores/lightbox";
import { useRoomUi } from "../stores/room";
import { AudioAttachment } from "./attachments/AudioAttachment";
import { FileAttachment } from "./attachments/FileAttachment";
import { ImageAttachment } from "./attachments/ImageAttachment";
import { VideoAttachment } from "./attachments/VideoAttachment";
import { MessageContextMenu, MessageDropdownMenu } from "./MessageMenu";
import { ReactionChips } from "./reactions/ReactionChips";
import { ReactionPopover } from "./reactions/ReactionPopover";
import { ReplyQuote } from "./ReplyQuote";
import { RichText } from "./RichText";

const hoverActionClass =
  "flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-white/[0.06] hover:text-ink data-[state=open]:bg-white/[0.08] data-[state=open]:text-ink";

export function DaySeparator({ date }: { date: string }) {
  return (
    <div className="flex justify-center py-3">
      <span className="rounded-full bg-elevated/80 px-3 py-1 text-[11px] font-medium text-muted ring-1 ring-line backdrop-blur">
        {formatDayLabel(date)}
      </span>
    </div>
  );
}

function StatusIcon({ status }: { status: Message["status"] }) {
  if (status === "sending")
    return <Clock3 className="size-3" aria-label="Sending" />;
  if (status === "failed")
    return (
      <AlertCircle
        className="size-3.5 text-danger"
        aria-label="Failed to send"
      />
    );
  return <Check className="size-3.5" aria-label="Sent" />;
}

function Meta({
  message,
  mine,
  overlay,
}: {
  message: Message;
  mine: boolean;
  overlay?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex select-none items-center gap-1 whitespace-nowrap text-[11px] tabular-nums leading-none",
        overlay
          ? "rounded-full bg-black/50 px-2 py-1 text-white/90 backdrop-blur-md"
          : "text-muted/80",
      )}
    >
      {formatTime(message.createdAt)}
      {mine && <StatusIcon status={message.status} />}
    </span>
  );
}

function SwipeToReply({
  enabled,
  mine,
  onReply,
  children,
}: {
  enabled: boolean;
  mine: boolean;
  onReply: () => void;
  children: ReactNode;
}) {
  const x = useMotionValue(0);
  const direction = mine ? -1 : 1;
  const iconOpacity = useTransform(x, (value) =>
    Math.min(Math.abs(value) / 64, 1),
  );
  const iconScale = useTransform(
    x,
    (value) => 0.6 + Math.min(Math.abs(value) / 64, 1) * 0.4,
  );

  if (!enabled) return <>{children}</>;

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x * direction > 64) {
      vibrate(10);
      onReply();
    }
  };

  return (
    <div className="relative min-w-0 max-w-full">
      <motion.span
        aria-hidden
        style={{ opacity: iconOpacity, scale: iconScale }}
        className={cn(
          "absolute top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-ink",
          mine ? "-right-10" : "-left-10",
        )}
      >
        <Reply className={cn("size-4", mine && "-scale-x-100")} />
      </motion.span>
      <motion.div
        drag="x"
        dragDirectionLock
        dragSnapToOrigin
        dragConstraints={
          mine ? { left: -90, right: 0 } : { left: 0, right: 90 }
        }
        dragElastic={{ left: mine ? 0.5 : 0, right: mine ? 0 : 0.5 }}
        style={{ x, touchAction: "pan-y" }}
        onDragEnd={onDragEnd}
      >
        {children}
      </motion.div>
    </div>
  );
}

interface MessageRowProps {
  room: Room;
  message: Message;
  mine: boolean;
  showDay: boolean;
  joinsPrevious: boolean;
  joinsNext: boolean;
  coarsePointer: boolean;
  onJump: (id: string) => void;
}

function MessageRowImpl({
  room,
  message,
  mine,
  showDay,
  joinsPrevious,
  joinsNext,
  coarsePointer,
  onJump,
}: MessageRowProps) {
  const highlighted = useRoomUi((state) => state.highlightedId === message.id);
  const { attachment, replyTo, text } = message;
  const visualMedia =
    attachment && (attachment.kind === "image" || attachment.kind === "video");
  const bare = !attachment && !replyTo && isEmojiOnly(text);
  const showName = !mine && !joinsPrevious;
  const reply = () => useComposer.getState().setReplyTo(room, message);
  const openImage = () =>
    attachment &&
    useLightbox.getState().open({
      src: attachment.url,
      fileName: attachment.fileName,
      caption: text || undefined,
      sender: message.sender.name,
      createdAt: message.createdAt,
    });

  const corners = mine
    ? cn(
        "rounded-[22px]",
        joinsPrevious && "rounded-tr-lg",
        joinsNext ? "rounded-br-lg" : "rounded-br-md",
      )
    : cn(
        "rounded-[22px]",
        joinsPrevious && "rounded-tl-lg",
        joinsNext ? "rounded-bl-lg" : "rounded-bl-md",
      );

  const mediaRadius = cn(
    "rounded-[18px]",
    (showName || replyTo) && "rounded-t-[10px]",
    text && "rounded-b-[10px]",
  );

  const bubble = (
    <div
      data-message-id={message.id}
      className={cn(
        "bubble-touch relative flex min-w-0 max-w-full flex-col text-[15px] leading-[1.45] transition-[opacity,box-shadow] duration-300",
        !bare && corners,
        !bare &&
          (mine
            ? "bg-gradient-to-br from-accent/[0.2] to-accent/[0.1] ring-1 ring-inset ring-accent/20"
            : "bg-white/[0.065] ring-1 ring-inset ring-white/[0.06]"),
        visualMedia && "p-1",
        highlighted && "animate-highlight",
        message.status === "sending" && "opacity-75",
      )}
    >
      {showName && (
        <span
          className={cn(
            "truncate px-3 pt-2 text-[13px] font-semibold",
            visualMedia && "px-2 pt-1 pb-1",
            senderColor(message.sender.name),
          )}
        >
          {message.sender.name}
        </span>
      )}

      {replyTo && (
        <div className={cn(visualMedia ? "-mx-0.5 mb-1" : "")}>
          <ReplyQuote reply={replyTo} mine={mine} onJump={onJump} />
        </div>
      )}

      {attachment?.kind === "image" && (
        <div className="relative">
          <ImageAttachment
            attachment={attachment}
            onOpen={openImage}
            className={mediaRadius}
          />
          {!text && (
            <span className="pointer-events-none absolute bottom-2 right-2">
              <Meta message={message} mine={mine} overlay />
            </span>
          )}
        </div>
      )}
      {attachment?.kind === "video" && (
        <div className="relative">
          <VideoAttachment attachment={attachment} className={mediaRadius} />
        </div>
      )}
      {attachment?.kind === "audio" && (
        <AudioAttachment
          messageId={message.id}
          attachment={attachment}
          sender={message.sender.name}
        />
      )}
      {attachment?.kind === "file" && (
        <FileAttachment attachment={attachment} />
      )}

      {text ? (
        <p
          dir="auto"
          className={cn(
            "whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
            bare ? "px-1 text-5xl leading-tight" : "px-3 pb-2",
            !bare && (showName && !attachment && !replyTo ? "pt-0.5" : "pt-2"),
            visualMedia && "px-2 pb-1.5",
          )}
        >
          <RichText text={text} />
          <span
            className={cn(
              "float-right ml-3 mt-[0.45em] translate-y-1",
              bare && "mt-6 text-sm",
            )}
          >
            <Meta message={message} mine={mine} />
          </span>
        </p>
      ) : (
        attachment &&
        attachment.kind !== "image" && (
          <span
            className={cn(
              "flex justify-end px-3 pb-2",
              attachment.kind === "video" && "px-2 pb-1 pt-1.5",
            )}
          >
            <Meta message={message} mine={mine} />
          </span>
        )
      )}
    </div>
  );

  return (
    <div className={cn("px-2 sm:px-4", joinsPrevious ? "pt-[3px]" : "pt-3")}>
      {showDay && <DaySeparator date={message.createdAt} />}
      <div
        className={cn(
          "group/row mx-auto flex w-full max-w-3xl items-end gap-2",
          mine ? "flex-row-reverse" : "flex-row",
        )}
      >
        {!mine &&
          (joinsNext ? (
            <span className="w-8 shrink-0" aria-hidden />
          ) : (
            <Avatar name={message.sender.name} className="mb-0.5" />
          ))}

        <div
          className={cn(
            "flex min-w-0 max-w-[min(82%,34rem)] flex-col",
            mine ? "items-end" : "items-start",
          )}
        >
          <SwipeToReply
            enabled={coarsePointer && !message.status}
            mine={mine}
            onReply={reply}
          >
            <MessageContextMenu room={room} message={message}>
              {bubble}
            </MessageContextMenu>
          </SwipeToReply>
          <ReactionChips room={room} message={message} mine={mine} />
        </div>

        {!coarsePointer && (
          <div
            className={cn(
              "mb-1 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover/row:opacity-100 has-[[data-state=open]]:opacity-100",
              mine ? "flex-row-reverse" : "flex-row",
            )}
          >
            {!message.status && (
              <>
                <ReactionPopover
                  room={room}
                  message={message}
                  align={mine ? "end" : "start"}
                  trigger={
                    <button
                      type="button"
                      aria-label="React"
                      className={hoverActionClass}
                    >
                      <SmilePlus className="size-4" />
                    </button>
                  }
                />
                <IconButton
                  label="Reply"
                  size="icon-sm"
                  tooltipSide="top"
                  onClick={reply}
                >
                  <Reply className={cn(mine && "-scale-x-100")} />
                </IconButton>
              </>
            )}
            <MessageDropdownMenu
              room={room}
              message={message}
              align={mine ? "end" : "start"}
              trigger={
                <button
                  type="button"
                  aria-label="More actions"
                  className={hoverActionClass}
                >
                  <MoreHorizontal className="size-4" />
                </button>
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}

export const MessageRow = memo(MessageRowImpl);
