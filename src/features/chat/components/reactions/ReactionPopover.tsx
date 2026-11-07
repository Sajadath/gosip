"use client";

import { Popover } from "radix-ui";
import { useState, type ReactNode } from "react";
import type { Message, Room } from "@/shared/chat";
import { useToggleReaction } from "../../hooks/useReactions";
import { EmojiPanel } from "./EmojiPanel";
import { QuickReactions } from "./QuickReactions";

export const popoverClass =
  "z-[150] overflow-hidden rounded-[22px] bg-elevated/95 shadow-[0_24px_64px_-12px_rgb(0_0_0/0.8)] ring-1 ring-line-strong backdrop-blur-xl outline-none origin-[var(--radix-popover-content-transform-origin)] data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out";

/** Desktop: hover the message, click the smiley, pick a quick reaction or open the full picker. */
export function ReactionPopover({
  room,
  message,
  align,
  trigger,
}: {
  room: Room;
  message: Message;
  align: "start" | "end";
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const react = useToggleReaction(room);

  const pick = (emoji: string) => {
    react(message, emoji);
    setOpen(false);
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setExpanded(false);
      }}
    >
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="top" align={align} sideOffset={8} collisionPadding={12} className={popoverClass}>
          {expanded ? (
            <EmojiPanel onSelect={pick} autoFocus />
          ) : (
            <QuickReactions message={message} onPick={pick} onMore={() => setExpanded(true)} />
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
