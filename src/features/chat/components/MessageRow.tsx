"use client";

import { AlertCircle, Check, CheckCheck, Clock3, Forward, MoreHorizontal, Reply, SmilePlus } from "lucide-react";
import { motion, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { HoverCard } from "radix-ui";
import { memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { IconButton } from "@/components/ui/IconButton";
import { StreamCard } from "@/features/stream/StreamCard";
import { vibrate } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { formatDayLabel, formatTime, isEmojiOnly, senderColor } from "@/lib/format";
import type { Member, Message, Room, RoomKind } from "@/shared/chat";
import { useComposer } from "../stores/composer";
import { useLightbox } from "../stores/lightbox";
import { useRoomUi } from "../stores/room";
import { AudioAttachment } from "./attachments/AudioAttachment";
import { FileAttachment } from "./attachments/FileAttachment";
import { ImageAttachment } from "./attachments/ImageAttachment";
import { VideoAttachment } from "./attachments/VideoAttachment";
import { getMessageReaders, MessageContextMenu, MessageDropdownMenu } from "./MessageMenu";
import { ReactionChips } from "./reactions/ReactionChips";
import { ReactionPopover } from "./reactions/ReactionPopover";
import { ReplyQuote } from "./ReplyQuote";
import { RichText } from "./RichText";
import {Poll} from "./Poll"

const hoverActionClass =
  "flex size-7 items-center justify-center rounded-full text-muted transition-colors duration-100 hover:bg-raised hover:text-ink data-[state=open]:bg-raised data-[state=open]:text-ink";

/** Signature curved Telegram bubble tail on the last message of a sender group. */
function BubbleTail({ mine }: { mine: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 11 18"
      className={cn(
        "pointer-events-none absolute bottom-0 h-[18px] w-[11px]",
        mine
          ? "-right-[7px] fill-[var(--bubble-mine)]"
          : "-left-[7px] -scale-x-100 fill-[var(--bubble-other)]",
      )}
    >
      <path d="M1 0C1 8.5 4.4 14.5 11 18H0V0Z" />
    </svg>
  );
}

export function DaySeparator({ date }: { date: string }) {
  return (
    <div className="flex justify-center py-2.5">
      <span className="tg-day-pill rounded-full px-3 py-1 text-[12.5px] font-medium shadow-sm">
        {formatDayLabel(date)}
      </span>
    </div>
  );
}

function UnreadMessagesDivider() {
  return (
    <div className="mx-auto my-2.5 flex w-full max-w-[740px] items-center gap-3 px-2" role="separator" aria-label="Unread messages">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-accent/45 to-accent/60" />
      <span className="tg-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11.5px] font-semibold text-accent-text shadow-sm">
        <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
        Unread messages
      </span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-accent/45 to-accent/60" />
    </div>
  );
}

function StatusIcon({
  status,
  mine,
  seen,
}: {
  status: Message["status"];
  mine: boolean;
  seen: boolean;
}) {
  if (status === "sending") return <Clock3 className="size-3" aria-label="Sending" />;
  if (status === "failed") {
    return (
      <AlertCircle
        className={cn("size-3.5", mine ? "text-amber-200" : "text-danger")}
        aria-label="Failed to send"
      />
    );
  }
  if (seen) {
    return <CheckCheck className="size-3.5" aria-label="Seen" />;
  }
  return <Check className="size-3.5 opacity-80" aria-label="Sent" />;
}

function SeenHoverCard({
  readers,
  roomKind,
  children,
}: {
  readers: Member[];
  roomKind: RoomKind | undefined;
  children: ReactNode;
}) {
  return (
    <HoverCard.Root openDelay={180} closeDelay={120}>
      <HoverCard.Trigger asChild>{children}</HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side="top"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="tg-menu z-[160] w-60 rounded-[18px] p-2.5 outline-none data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            {readers.length > 0 ? (
              <CheckCheck className="size-3.5 text-accent-text" aria-hidden="true" />
            ) : (
              <Check className="size-3.5 text-subtle" aria-hidden="true" />
            )}
            <span>
              {readers.length === 0
                ? "Sent · Not seen yet"
                : roomKind === "dm"
                  ? `Seen · ${formatTime(readers[0].lastReadAt)}`
                  : `Seen by ${readers.length}`}
            </span>
          </div>

          {readers.length > 0 && roomKind !== "dm" && (
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto overscroll-contain border-t border-line pt-2">
              {readers.map((reader) => (
                <li key={reader.id}>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      useRoomUi.getState().openProfile(reader.id);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-raised/85"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Avatar name={reader.name} src={reader.avatarUrl} className="size-6 text-[9px]" />
                      <span className="truncate text-xs font-medium text-ink" dir="auto">
                        {reader.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10.5px] tabular-nums text-subtle">
                      {formatTime(reader.lastReadAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

function Meta({
  message,
  mine,
  coarsePointer,
  overlay,
  bare,
  glass,
}: {
  message: Message;
  mine: boolean;
  coarsePointer: boolean;
  overlay?: boolean;
  bare?: boolean;
  glass?: boolean;
}) {
  const members = useRoomUi((state) => state.members);
  const roomKind = useRoomUi((state) => state.roomInfo?.kind);
  const readers = useMemo(
    () => (mine && roomKind !== "saved" ? getMessageReaders(message, members) : []),
    [mine, roomKind, message, members],
  );
  const seen = roomKind === "saved" ? true : readers.length > 0;
  const showHoverSeen = mine && !coarsePointer && !message.status && roomKind !== "saved";

  const pill = (
    <span
      dir="ltr"
      className={cn(
        "inline-flex select-none items-center gap-1 whitespace-nowrap text-[11px] tabular-nums leading-none",
        showHoverSeen && "pointer-events-auto cursor-default",
        overlay
          ? "rounded-full bg-black/50 px-2 py-1 text-white/95 backdrop-blur-sm"
          : bare
            ? "tg-day-pill rounded-full px-2 py-0.5"
            : glass
              ? "text-muted"
              : mine
                ? "text-white/78"
                : "text-subtle",
      )}
    >
      {message.editedAt && <span className="italic opacity-85">edited</span>}
      {formatTime(message.createdAt)}
      {mine && <StatusIcon status={message.status} mine={mine && !bare && !overlay && !glass} seen={seen} />}
    </span>
  );

  if (!showHoverSeen) return pill;

  return (
    <SeenHoverCard readers={readers} roomKind={roomKind}>
      {pill}
    </SeenHoverCard>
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
  const iconOpacity = useTransform(x, (value) => Math.min(Math.abs(value) / 64, 1));
  const iconScale = useTransform(x, (value) => 0.6 + Math.min(Math.abs(value) / 64, 1) * 0.4);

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
        aria-hidden="true"
        style={{ opacity: iconOpacity, scale: iconScale }}
        className={cn(
          "tg-glass absolute top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink",
          mine ? "-right-10" : "-left-10",
        )}
      >
        <Reply className={cn("size-4", mine && "-scale-x-100")} />
      </motion.span>
      <motion.div
        drag="x"
        dragDirectionLock
        dragSnapToOrigin
        dragConstraints={mine ? { left: -90, right: 0 } : { left: 0, right: 90 }}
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
  showUnreadDivider?: boolean;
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
  showUnreadDivider = false,
  joinsPrevious,
  joinsNext,
  coarsePointer,
  onJump,
}: MessageRowProps) {
  const highlighted = useRoomUi((state) => state.highlightedId === message.id);
  const selectionMode = useRoomUi((state) => state.selectedIds.length > 0);
  const isSelected = useRoomUi((state) => state.selectedIds.includes(message.id));
  const isUnseenMention = useRoomUi((state) => state.mentionIds.includes(message.id));

  const rowRef = useRef<HTMLDivElement>(null);

  // Only observe visibility for unseen @mention messages — keeps the "@" jump button active until actually viewed!
  useEffect(() => {
    if (!isUnseenMention) return;
    const el = rowRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    let timer: number | null = null;
    const markIfVisible = (intersecting: boolean) => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (intersecting && !document.hidden) {
        timer = window.setTimeout(() => {
          if (!document.hidden) {
            useRoomUi.getState().markMentionSeen(message.id);
          }
        }, 550);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) markIfVisible(entry.isIntersecting && entry.intersectionRatio >= 0.45);
      },
      { threshold: [0.45] },
    );
    observer.observe(el);

    const onVisibility = () => {
      if (document.hidden && timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [isUnseenMention, message.id]);

  const { attachment, replyTo, forwardedFrom, text, stream } = message;
  const visualMedia = attachment && (attachment.kind === "image" || attachment.kind === "video");
  const inlineMetaAttachment = !text && attachment && (attachment.kind === "audio" || attachment.kind === "file");
  const bare = !attachment && !stream && !replyTo && !forwardedFrom && isEmojiOnly(text);
  const isStreamCard = Boolean(stream);
  const showName = !mine && !joinsPrevious && !isStreamCard;
  const hasTail = !bare && !isStreamCard && !joinsNext;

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
        "rounded-[16px]",
        joinsPrevious && "rounded-tr-[6px]",
        joinsNext ? "rounded-br-[6px]" : "rounded-br-[4px]",
      )
    : cn(
        "rounded-[16px]",
        joinsPrevious && "rounded-tl-[6px]",
        joinsNext ? "rounded-bl-[6px]" : "rounded-bl-[4px]",
      );

  const mediaRadius = cn(
    "rounded-[12px]",
    (showName || replyTo || forwardedFrom) && "rounded-t-[8px]",
    text && "rounded-b-[8px]",
  );
  const metaNode = <Meta message={message} mine={mine} coarsePointer={coarsePointer} glass={isStreamCard} />;

  const bubble = (
    <div
      data-message-id={message.id}
      className={cn(
        "bubble-touch relative flex min-w-0 max-w-full flex-col text-[15px] leading-[1.4] transition-[opacity,box-shadow] duration-200",
        isStreamCard
          ? "rounded-[22px]"
          : cn(
              !bare && corners,
              !bare && "tg-bubble-shadow",
              !bare && (mine ? "bg-bubble-mine text-bubble-mine-ink" : "bg-bubble-other text-ink"),
              visualMedia && "p-1",
            ),
        highlighted && "animate-highlight",
        message.status === "sending" && "animate-pop-in opacity-75",
      )}
    >
      {hasTail && <BubbleTail mine={mine} />}

      {showName &&
        (message.sender.id ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              useRoomUi.getState().openProfile(message.sender.id!);
            }}
            className={cn(
              "max-w-full truncate px-3 pt-1.5 text-left text-[12.5px] font-semibold leading-tight hover:underline",
              visualMedia && "px-2 pb-1 pt-1.5",
              senderColor(message.sender.name),
            )}
          >
            {message.sender.name}
          </button>
        ) : (
          <span
            className={cn(
              "truncate px-3 pt-1.5 text-[12.5px] font-semibold leading-tight",
              visualMedia && "px-2 pb-1 pt-1.5",
              senderColor(message.sender.name),
            )}
          >
            {message.sender.name}
          </span>
        ))}

      {forwardedFrom && (
        <div
          className={cn(
            "flex items-center gap-1 px-3 text-[11.5px] leading-tight",
            showName ? "pt-0.5" : "pt-1.5",
            visualMedia && "px-2 pb-1",
            mine ? "text-white/80" : "text-accent-text",
          )}
        >
          <Forward className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate">
            Forwarded from{" "}
            {forwardedFrom.id ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  useRoomUi.getState().openProfile(forwardedFrom.id!);
                }}
                className="font-semibold hover:underline"
              >
                {forwardedFrom.name}
              </button>
            ) : (
              <span className="font-semibold">{forwardedFrom.name}</span>
            )}
          </span>
        </div>
      )}

      {replyTo && (
        <div className={cn(visualMedia ? "-mx-0.5 mb-1" : "")}>
          <ReplyQuote reply={replyTo} mine={mine} onJump={onJump} />
        </div>
      )}

      {attachment?.kind === "image" && (
        <div className="relative">
          <ImageAttachment attachment={attachment} onOpen={openImage} className={mediaRadius} />
          {!text && (
            <span className="absolute bottom-2 right-2">
              <Meta message={message} mine={mine} coarsePointer={coarsePointer} overlay />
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
          mine={mine}
          meta={inlineMetaAttachment ? metaNode : undefined}
        />
      )}
      {attachment?.kind === "file" && (
        <FileAttachment attachment={attachment} mine={mine} meta={inlineMetaAttachment ? metaNode : undefined} />
      )}

      {stream && <StreamCard room={room} message={message} mine={mine} meta={metaNode} />}

      {!stream && text ? (
        <p
          dir="auto"
          className={cn(
            "flow-root whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
            bare ? "px-1 leading-tight" : "px-3 pb-1.5",
            !bare && ((showName || forwardedFrom) && !attachment && !replyTo ? "pt-0.5" : "pt-1.5"),
            visualMedia && "px-2 pb-1.5",
          )}
        >
          {text.startsWith("[Poll] ")&&text.split("\n").length>=3?<Poll message={message} room={room}/>:<RichText text={text} mine={mine && !bare} bare={bare} />}
          <span className={cn("float-end ms-2.5 mt-[0.35em]", bare && "mt-7 text-sm")}>
            <Meta message={message} mine={mine} coarsePointer={coarsePointer} bare={bare} />
          </span>
        </p>
      ) : (
        !stream &&
        attachment &&
        attachment.kind === "video" && (
          <span className="flex justify-end px-2 pb-1 pt-1.5">{metaNode}</span>
        )
      )}
    </div>
  );

  const selectable = !message.status;

  return (
    <div
      ref={rowRef}
      onClick={
        selectionMode && selectable
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
              useRoomUi.getState().toggleSelected(message.id);
            }
          : undefined
      }
      className={cn(
        "px-3 transition-colors duration-150 sm:px-4",
        joinsPrevious ? "pt-[3px]" : "pt-2",
        selectionMode && selectable && "cursor-pointer select-none",
        isSelected && "bg-accent/14",
      )}
    >
      {showDay && <DaySeparator date={message.createdAt} />}
      {showUnreadDivider && <UnreadMessagesDivider />}
      <div className="mx-auto flex w-full max-w-[740px] items-center gap-2">
        {selectionMode && (
          <button
            type="button"
            disabled={!selectable}
            aria-label={isSelected ? "Deselect message" : "Select message"}
            aria-pressed={isSelected}
            onClick={(event) => {
              event.stopPropagation();
              if (selectable) useRoomUi.getState().toggleSelected(message.id);
            }}
            className={cn(
              "flex size-5.5 shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color,transform] duration-150",
              !selectable && "opacity-30",
              isSelected
                ? "scale-105 border-accent bg-accent text-accent-ink shadow-sm"
                : "border-line-strong bg-surface/60 hover:border-accent/70",
            )}
          >
            {isSelected && <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />}
          </button>
        )}

        <div
          className={cn(
            "group/row flex min-w-0 flex-1 items-end gap-2.5",
            mine ? "flex-row-reverse" : "flex-row",
            selectionMode && "pointer-events-none",
          )}
        >
          {!mine &&
            (joinsNext ? (
              <span className="w-8 shrink-0" aria-hidden="true" />
            ) : message.sender.id ? (
              <button
                type="button"
                onClick={() => useRoomUi.getState().openProfile(message.sender.id!)}
                aria-label={`View ${message.sender.name}'s profile`}
                className="shrink-0 rounded-full transition-transform duration-150 hover:scale-105 active:scale-95"
              >
                <Avatar name={message.sender.name} src={message.sender.avatarUrl} className="size-8 text-[11px]" />
              </button>
            ) : (
              <Avatar name={message.sender.name} src={message.sender.avatarUrl} className="size-8 text-[11px]" />
            ))}

          <div className={cn("flex min-w-0 max-w-[min(82%,32rem)] flex-col", mine ? "items-end" : "items-start")}>
            <SwipeToReply enabled={coarsePointer && !message.status && !selectionMode} mine={mine} onReply={reply}>
              {selectionMode ? (
                bubble
              ) : (
                <MessageContextMenu room={room} message={message}>
                  {bubble}
                </MessageContextMenu>
              )}
            </SwipeToReply>
            <ReactionChips room={room} message={message} mine={mine} />
          </div>

          {!coarsePointer && !selectionMode && (
            <div
              className={cn(
                "tg-glass mb-0.5 flex shrink-0 translate-y-0.5 scale-95 items-center gap-0.5 rounded-full p-0.5 opacity-0 transition-[opacity,transform] duration-200 ease-[var(--ease-out-expo)] group-focus-within/row:translate-y-0 group-focus-within/row:scale-100 group-focus-within/row:opacity-100 group-hover/row:translate-y-0 group-hover/row:scale-100 group-hover/row:opacity-100 has-[[data-state=open]]:translate-y-0 has-[[data-state=open]]:scale-100 has-[[data-state=open]]:opacity-100",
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
                      <button type="button" aria-label="React" className={hoverActionClass}>
                        <SmilePlus className="size-4" aria-hidden="true" />
                      </button>
                    }
                  />
                  <IconButton
                    label="Reply"
                    size="icon-sm"
                    tooltipSide="top"
                    onClick={reply}
                    className="size-7 text-muted hover:text-ink"
                  >
                    <Reply className={cn(mine && "-scale-x-100")} aria-hidden="true" />
                  </IconButton>
                </>
              )}
              <MessageDropdownMenu
                room={room}
                message={message}
                align={mine ? "end" : "start"}
                trigger={
                  <button type="button" aria-label="More actions" className={hoverActionClass}>
                    <MoreHorizontal className="size-4" aria-hidden="true" />
                  </button>
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const MessageRow = memo(MessageRowImpl);
