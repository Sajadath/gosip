"use client";

import { AnimatePresence, motion } from "motion/react";
import { Popover } from "radix-ui";
import { useState, type ReactNode } from "react";
import { SPRING_SNAPPY } from "@/lib/motion";
import type { Message, Room } from "@/shared/chat";
import { useToggleReaction } from "../../hooks/useReactions";
import { EmojiPanel } from "./EmojiPanel";
import { QuickReactions } from "./QuickReactions";

export const popoverClass =
  "tg-menu z-[150] overflow-hidden rounded-[20px] outline-none origin-[var(--radix-popover-content-transform-origin)] data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out";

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
          <AnimatePresence mode="wait" initial={false}>
            {expanded ? (
              <motion.div
                key="panel"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={SPRING_SNAPPY}
              >
                <EmojiPanel onSelect={pick} autoFocus emptyHint="Pick a reaction" />
              </motion.div>
            ) : (
              <motion.div
                key="quick"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={SPRING_SNAPPY}
              >
                <QuickReactions message={message} onPick={pick} onMore={() => setExpanded(true)} />
              </motion.div>
            )}
          </AnimatePresence>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
