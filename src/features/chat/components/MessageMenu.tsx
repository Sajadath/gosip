"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  Copy,
  Forward,
  Link2,
  Pencil,
  Pin,
  Plus,
  Reply,
  RotateCw,
  Trash2,
} from "lucide-react";
import { ContextMenu, Dialog, DropdownMenu } from "radix-ui";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { sileo } from "sileo";
import { AppleEmoji, EmojiText } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { menuContentClass, menuDangerItemClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { useAuth } from "@/features/auth/store";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import { copyText, vibrate } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { formatFullDateTime, formatTime } from "@/lib/format";
import type { Member, Message, Room } from "@/shared/chat";
import { downloadUrl, roomsApi } from "../api";
import { removeMessage } from "../cache";
import { useSend } from "../hooks/useMessageActions";
import { hasReacted, useToggleReaction } from "../hooks/useReactions";
import { useComposer } from "../stores/composer";
import { useRoomUi } from "../stores/room";
import { useQuickReactions } from "./reactions/QuickReactions";

export function getMessageReaders(message: Message, members: Member[]): Member[] {
  if (message.status) return [];
  const msgTime = Date.parse(message.createdAt);
  if (Number.isNaN(msgTime)) return [];
  return members
    .filter((m) => {
      if (message.sender.id && m.id === message.sender.id) return false;
      const readTime = Date.parse(m.lastReadAt);
      return !Number.isNaN(readTime) && readTime >= msgTime;
    })
    .sort((a, b) => b.lastReadAt.localeCompare(a.lastReadAt));
}

export interface MenuAction {
  key: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
}

function triggerDownload(url: string, fileName: string) {
  const anchor = document.createElement("a");
  anchor.href = downloadUrl(url, fileName);
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function useMessageMenuActions(room: Room, message: Message): MenuAction[] {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const roomInfo = useRoomUi((state) => state.roomInfo);
  const send = useSend(room);
  const actions: MenuAction[] = [];
  const delivered = !message.status;
  const attachment = message.attachment;

  const isMine = !!user?.id && message.sender.id === user.id;
  const isStaff = roomInfo?.myRole === "owner" || roomInfo?.myRole === "admin";
  const canPin =
    delivered &&
    !roomInfo?.isDraft &&
    (roomInfo?.kind === "saved" || roomInfo?.kind === "dm" || (roomInfo?.kind === "group" && isStaff));
  const isPinned = roomInfo?.pinnedMessage?.id === message.id;
  const canDelete = message.status === "failed" || (message.status !== "sending" && (isMine || isStaff));

  if (delivered) {
    actions.push({
      key: "reply",
      label: "Reply",
      icon: <Reply aria-hidden="true" />,
      onSelect: () => useComposer.getState().setReplyTo(room, message),
    });
  }
  if (delivered && !message.stream) {
    actions.push({
      key: "forward",
      label: "Forward",
      icon: <Forward aria-hidden="true" />,
      onSelect: () => useRoomUi.getState().openForward([message]),
    });
  }
  if (delivered) {
    actions.push({
      key: "select",
      label: "Select",
      icon: <CheckSquare aria-hidden="true" />,
      onSelect: () => useRoomUi.getState().enterSelection(message.id),
    });
  }
  if (delivered && isMine && message.text && !message.stream) {
    actions.push({
      key: "edit",
      label: "Edit",
      icon: <Pencil aria-hidden="true" />,
      onSelect: () => useComposer.getState().setEditing(room, message),
    });
  }
  if (canPin) {
    actions.push({
      key: "pin",
      label: isPinned ? "Unpin" : "Pin message",
      icon: <Pin aria-hidden="true" />,
      onSelect: async () => {
        try {
          const { room: updated } = await roomsApi.update(room, {
            pinnedMessageId: isPinned ? null : message.id,
          });
          useRoomUi.getState().setRoomInfo(updated);
          sileo.success({ title: isPinned ? "Message unpinned" : "Message pinned" });
        } catch (error) {
          sileo.error({ title: "Couldn't update pin", description: (error as Error).message });
        }
      },
    });
  }
  if (message.text) {
    actions.push({
      key: "copy",
      label: "Copy text",
      icon: <Copy aria-hidden="true" />,
      onSelect: async () => {
        if (await copyText(message.text)) sileo.success({ title: "Copied to clipboard" });
        else sileo.error({ title: "Couldn't access the clipboard" });
      },
    });
  }
  if (attachment) {
    actions.push(
      {
        key: "download",
        label: "Download",
        icon: <ArrowDownToLine aria-hidden="true" />,
        onSelect: () => triggerDownload(attachment.url, attachment.fileName),
      },
      {
        key: "copy-link",
        label: "Copy file link",
        icon: <Link2 aria-hidden="true" />,
        onSelect: async () => {
          const ok = await copyText(new URL(attachment.url, window.location.href).href);
          if (ok) sileo.success({ title: "Link copied" });
        },
      },
    );
  }
  if (message.status === "failed") {
    actions.push({
      key: "retry",
      label: "Try again",
      icon: <RotateCw aria-hidden="true" />,
      onSelect: () => {
        removeMessage(queryClient, room, message.id);
        send({ id: message.id, text: message.text, replyTo: message.replyTo });
      },
    });
  }
  if (canDelete) {
    actions.push({
      key: "delete",
      label: message.status === "failed" ? "Discard" : "Delete",
      icon: <Trash2 aria-hidden="true" />,
      danger: true,
      onSelect: () =>
        message.status === "failed"
          ? removeMessage(queryClient, room, message.id)
          : useRoomUi.getState().askDelete(message),
    });
  }
  return actions;
}

type Primitives = typeof ContextMenu | typeof DropdownMenu;

function ReactionRow({ room, message, Menu }: { room: Room; message: Message; Menu: typeof DropdownMenu }) {
  const react = useToggleReaction(room);
  const { user } = useAuth();
  const emojis = useQuickReactions();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-0.5 px-0.5 pb-1">
        {emojis.map((emoji) => (
          <Menu.Item
            key={emoji}
            aria-label={`React with ${emoji}`}
            onSelect={() => react(message, emoji)}
            className={cn(
              "flex size-9 cursor-pointer select-none items-center justify-center rounded-full outline-none transition-transform duration-100 data-[highlighted]:scale-115 data-[highlighted]:bg-raised",
              user && hasReacted(message, emoji, user.id) && "bg-accent-subtle",
            )}
          >
            <AppleEmoji emoji={emoji} size={22} decorative />
          </Menu.Item>
        ))}
        <Menu.Item
          aria-label="More reactions"
          onSelect={() => window.setTimeout(() => useRoomUi.getState().openPicker(message), 0)}
          className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-raised text-muted outline-none data-[highlighted]:text-ink"
        >
          <Plus className="size-4" aria-hidden="true" />
        </Menu.Item>
      </div>
      <Menu.Separator className={menuSeparatorClass} />
    </>
  );
}

function DesktopSeenSection({ message }: { message: Message }) {
  const roomKind = useRoomUi((state) => state.roomInfo?.kind);
  const members = useRoomUi((state) => state.members);
  const readers = useMemo(() => getMessageReaders(message, members), [message, members]);

  if (message.status || roomKind === "saved") return null;

  return (
    <div className="mx-1 mb-1 rounded-xl bg-raised/55 px-2 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
          {readers.length > 0 ? (
            <CheckCheck className="size-3.5 text-accent-text" aria-hidden="true" />
          ) : (
            <Check className="size-3.5 text-subtle" aria-hidden="true" />
          )}
          {readers.length === 0
            ? "Not seen yet"
            : roomKind === "dm"
              ? `Seen · ${formatTime(readers[0].lastReadAt)}`
              : `Seen by ${readers.length}`}
        </span>
        {readers.length > 0 && roomKind !== "dm" && (
          <span className="flex -space-x-1.5">
            {readers.slice(0, 4).map((r) => (
              <Avatar
                key={r.id}
                name={r.name}
                src={r.avatarUrl}
                className="size-4.5 text-[8px] ring-1 ring-surface"
              />
            ))}
          </span>
        )}
      </div>
      {readers.length > 0 && roomKind !== "dm" && (
        <ul className="mt-1.5 max-h-28 space-y-1 overflow-y-auto border-t border-line pt-1.5">
          {readers.map((reader) => (
            <li key={reader.id} className="flex items-center justify-between gap-2 text-[11.5px]">
              <span className="flex min-w-0 items-center gap-1.5">
                <Avatar name={reader.name} src={reader.avatarUrl} className="size-4.5 text-[8px]" />
                <span className="truncate font-medium text-ink" dir="auto">
                  {reader.name}
                </span>
              </span>
              <span className="shrink-0 text-[10px] tabular-nums text-subtle">{formatTime(reader.lastReadAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MenuBody({ room, message, Menu: primitives }: { room: Room; message: Message; Menu: Primitives }) {
  const Menu = primitives as typeof DropdownMenu;
  const actions = useMessageMenuActions(room, message);
  const destructive = actions.filter((action) => action.danger);
  const regular = actions.filter((action) => !action.danger);
  return (
    <>
      {!message.status && <ReactionRow room={room} message={message} Menu={Menu} />}
      <Menu.Label className="px-2.5 pb-1 pt-1 text-[11px] font-medium text-subtle">
        {formatFullDateTime(message.createdAt)}
      </Menu.Label>
      <DesktopSeenSection message={message} />
      {regular.map((action) => (
        <Menu.Item key={action.key} className={menuItemClass} onSelect={action.onSelect}>
          {action.icon}
          {action.label}
        </Menu.Item>
      ))}
      {destructive.length > 0 && regular.length > 0 && <Menu.Separator className={menuSeparatorClass} />}
      {destructive.map((action) => (
        <Menu.Item key={action.key} className={cn(menuItemClass, menuDangerItemClass)} onSelect={action.onSelect}>
          {action.icon}
          {action.label}
        </Menu.Item>
      ))}
    </>
  );
}

/**
 * Telegram/iOS-style responsive action sheet for touch/mobile long-press.
 * Includes an expandable "Seen by" reader list + viewport-safe Apple emoji quick reactions.
 */
function MobileMessageSheet({
  room,
  message,
  open,
  onOpenChange,
}: {
  room: Room;
  message: Message;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const actions = useMessageMenuActions(room, message);
  const react = useToggleReaction(room);
  const { user } = useAuth();
  const roomKind = useRoomUi((state) => state.roomInfo?.kind);
  const members = useRoomUi((state) => state.members);
  const emojis = useQuickReactions();
  const [seenExpanded, setSeenExpanded] = useState(false);

  const readers = useMemo(() => getMessageReaders(message, members), [message, members]);
  const showSeenCard = !message.status && roomKind !== "saved";

  const regular = actions.filter((a) => !a.danger);
  const destructive = actions.filter((a) => a.danger);

  const previewText =
    message.text ||
    (message.attachment
      ? message.attachment.voice
        ? "Voice message"
        : message.attachment.fileName
      : message.stream
        ? message.stream.title
        : "Message");

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) setSeenExpanded(false);
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[140] bg-scrim backdrop-blur-[4px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[141] mx-auto flex max-h-[86dvh] w-full max-w-[400px] flex-col gap-2.5 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 outline-none data-[state=open]:animate-sheet-in data-[state=closed]:animate-sheet-out"
        >
          <Dialog.Title className="sr-only">Message actions</Dialog.Title>

          {/* Compact message context preview */}
          <div className="tg-menu shrink-0 rounded-[18px] px-3.5 py-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-xs font-semibold text-accent-text" dir="auto">
                {message.sender.name}
              </span>
              <span className="shrink-0 text-[10.5px] tabular-nums text-subtle">
                {formatFullDateTime(message.createdAt)}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink" dir="auto">
              <EmojiText text={previewText} emojiSize={16} />
            </p>
          </div>

          {/* Viewport-safe Apple Emoji quick reaction pill */}
          {!message.status && (
            <div className="tg-menu flex shrink-0 items-center justify-between gap-1 overflow-x-auto rounded-full px-2 py-1.5">
              {emojis.map((emoji) => {
                const active = !!user && hasReacted(message, emoji, user.id);
                return (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`React with ${emoji}`}
                    aria-pressed={active}
                    onClick={() => {
                      vibrate(8);
                      react(message, emoji);
                      onOpenChange(false);
                    }}
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-full transition-transform duration-100 active:scale-90",
                      active ? "bg-accent-subtle ring-1 ring-inset ring-accent-text/45" : "hover:bg-raised",
                    )}
                  >
                    <AppleEmoji emoji={emoji} size={25} decorative />
                  </button>
                );
              })}
              <button
                type="button"
                aria-label="More reactions"
                onClick={() => {
                  onOpenChange(false);
                  window.setTimeout(() => useRoomUi.getState().openPicker(message), 60);
                }}
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-raised text-muted transition-colors active:scale-90 active:text-ink"
              >
                <Plus className="size-4.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Real "Seen by" card on mobile hold */}
          {showSeenCard && (
            <div className="tg-menu shrink-0 overflow-hidden rounded-[18px]">
              <button
                type="button"
                disabled={readers.length === 0 || roomKind === "dm"}
                onClick={() => setSeenExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left disabled:cursor-default"
              >
                <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-ink">
                  {readers.length > 0 ? (
                    <CheckCheck className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
                  ) : (
                    <Check className="size-4 shrink-0 text-subtle" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {readers.length === 0
                      ? "Not seen yet"
                      : roomKind === "dm"
                        ? `Seen by ${readers[0].name} · ${formatTime(readers[0].lastReadAt)}`
                        : `Seen by ${readers.length} ${readers.length === 1 ? "person" : "people"}`}
                  </span>
                </span>
                {readers.length > 0 && roomKind !== "dm" && (
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="flex -space-x-1.5">
                      {readers.slice(0, 3).map((r) => (
                        <Avatar
                          key={r.id}
                          name={r.name}
                          src={r.avatarUrl}
                          className="size-5 text-[8px] ring-2 ring-surface"
                        />
                      ))}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-4 text-subtle transition-transform duration-200",
                        seenExpanded && "rotate-180",
                      )}
                      aria-hidden="true"
                    />
                  </span>
                )}
              </button>

              {seenExpanded && readers.length > 0 && roomKind !== "dm" && (
                <ul className="max-h-36 space-y-0.5 overflow-y-auto border-t border-line p-1.5">
                  {readers.map((reader) => (
                    <li key={reader.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChange(false);
                          useRoomUi.getState().openProfile(reader.id);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left active:bg-raised"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Avatar name={reader.name} src={reader.avatarUrl} className="size-7 text-[10px]" />
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold text-ink" dir="auto">
                              {reader.name}
                            </span>
                            <span className="block truncate text-[10.5px] text-subtle">@{reader.username}</span>
                          </span>
                        </span>
                        <span className="shrink-0 text-[11px] tabular-nums text-subtle">
                          {formatTime(reader.lastReadAt)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Touch-friendly scrollable actions card */}
          <div className="tg-menu min-h-0 overflow-y-auto overscroll-contain rounded-[20px] p-1.5">
            {regular.map((action) => (
              <button
                key={action.key}
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  action.onSelect();
                }}
                className="flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[15px] font-medium text-ink transition-colors active:bg-raised [&_svg]:size-[18px] [&_svg]:text-muted"
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            ))}
            {destructive.length > 0 && regular.length > 0 && <div className={menuSeparatorClass} />}
            {destructive.map((action) => (
              <button
                key={action.key}
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  action.onSelect();
                }}
                className="flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[15px] font-medium text-danger transition-colors active:bg-danger-subtle [&_svg]:size-[18px] [&_svg]:text-danger"
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const LONG_PRESS_MS = 420;
const MOVE_CANCEL_PX = 10;

export function MessageContextMenu({
  room,
  message,
  children,
}: {
  room: Room;
  message: Message;
  children: ReactNode;
}) {
  const coarsePointer = useCoarsePointer();
  const [sheetOpen, setSheetOpen] = useState(false);
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  };

  if (coarsePointer) {
    return (
      <>
        <div
          className="min-w-0 max-w-full"
          onPointerDown={(event) => {
            if (!event.isPrimary) return;
            suppressClickRef.current = false;
            startPosRef.current = { x: event.clientX, y: event.clientY };
            timerRef.current = window.setTimeout(() => {
              timerRef.current = null;
              suppressClickRef.current = true;
              vibrate(14);
              setSheetOpen(true);
            }, LONG_PRESS_MS);
          }}
          onPointerMove={(event) => {
            const start = startPosRef.current;
            if (!start || timerRef.current === null) return;
            if (
              Math.abs(event.clientX - start.x) > MOVE_CANCEL_PX ||
              Math.abs(event.clientY - start.y) > MOVE_CANCEL_PX
            ) {
              clearTimer();
            }
          }}
          onPointerUp={clearTimer}
          onPointerCancel={clearTimer}
          onClickCapture={(event) => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            clearTimer();
            vibrate(12);
            setSheetOpen(true);
          }}
        >
          {children}
        </div>
        <MobileMessageSheet room={room} message={message} open={sheetOpen} onOpenChange={setSheetOpen} />
      </>
    );
  }

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className={menuContentClass} collisionPadding={16}>
          <MenuBody room={room} message={message} Menu={ContextMenu} />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

export function MessageDropdownMenu({
  room,
  message,
  trigger,
  align,
}: {
  room: Room;
  message: Message;
  trigger: ReactNode;
  align: "start" | "end";
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={menuContentClass} align={align} sideOffset={6} collisionPadding={16}>
          <MenuBody room={room} message={message} Menu={DropdownMenu} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
