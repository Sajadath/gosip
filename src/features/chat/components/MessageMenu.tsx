"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, Copy, Link2, Pencil, Pin, Plus, Reply, RotateCw, Trash2 } from "lucide-react";
import { ContextMenu, DropdownMenu } from "radix-ui";
import type { ReactNode } from "react";
import { sileo } from "sileo";
import { menuContentClass, menuDangerItemClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { useAuth } from "@/features/auth/store";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { formatFullDateTime } from "@/lib/format";
import type { Message, Room } from "@/shared/chat";
import { downloadUrl, roomsApi } from "../api";
import { removeMessage } from "../cache";
import { useSend } from "../hooks/useMessageActions";
import { hasReacted, useToggleReaction } from "../hooks/useReactions";
import { useQuickReactions } from "./reactions/QuickReactions";
import { useComposer } from "../stores/composer";
import { useRoomUi } from "../stores/room";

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
      <div className="flex items-center gap-0.5 px-0.5 pb-1">
        {emojis.map((emoji) => (
          <Menu.Item
            key={emoji}
            aria-label={`React with ${emoji}`}
            onSelect={() => react(message, emoji)}
            className={cn(
              "flex size-9 cursor-pointer select-none items-center justify-center rounded-full text-[22px] leading-none outline-none transition-transform duration-100 data-[highlighted]:scale-110 data-[highlighted]:bg-raised",
              user && hasReacted(message, emoji, user.id) && "bg-accent-subtle",
            )}
          >
            {emoji}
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

function MenuBody({ room, message, Menu: primitives }: { room: Room; message: Message; Menu: Primitives }) {
  const Menu = primitives as typeof DropdownMenu;
  const actions = useMessageMenuActions(room, message);
  const destructive = actions.filter((action) => action.danger);
  const regular = actions.filter((action) => !action.danger);
  return (
    <>
      {!message.status && <ReactionRow room={room} message={message} Menu={Menu} />}
      <Menu.Label className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium text-subtle">
        {formatFullDateTime(message.createdAt)}
      </Menu.Label>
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

export function MessageContextMenu({
  room,
  message,
  children,
}: {
  room: Room;
  message: Message;
  children: ReactNode;
}) {
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className={menuContentClass} collisionPadding={12}>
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
        <DropdownMenu.Content className={menuContentClass} align={align} sideOffset={6} collisionPadding={12}>
          <MenuBody room={room} message={message} Menu={DropdownMenu} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
