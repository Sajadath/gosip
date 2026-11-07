"use client";

import { AnimatePresence, motion } from "motion/react";
import { Tip } from "@/components/ui/Tip";
import { useIdentity } from "@/features/identity/store";
import { vibrate } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import type { Message, ReactionUser, Room } from "@/shared/chat";
import { useToggleReaction } from "../../hooks/useReactions";

function whoReacted(users: ReactionUser[], clientId: string) {
  const names = users.map((user) => (user.id === clientId ? "You" : user.name));
  const mineFirst = [...names.filter((name) => name === "You"), ...names.filter((name) => name !== "You")];
  if (mineFirst.length <= 3) return mineFirst.join(", ").replace(/, ([^,]*)$/, " and $1");
  return `${mineFirst.slice(0, 2).join(", ")} and ${mineFirst.length - 2} others`;
}

export function ReactionChips({ room, message, mine }: { room: Room; message: Message; mine: boolean }) {
  const clientId = useIdentity((state) => state.clientId);
  const react = useToggleReaction(room);
  const reactions = message.reactions ?? [];

  return (
    <AnimatePresence initial={false}>
      {reactions.length > 0 && (
        <motion.div
          key="chips"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className={cn("-mt-2 flex max-w-full flex-wrap gap-1 px-1.5", mine ? "justify-end" : "justify-start")}
        >
          <AnimatePresence initial={false}>
            {reactions.map((reaction) => {
              const active = reaction.users.some((user) => user.id === clientId);
              return (
                <Tip key={reaction.emoji} label={whoReacted(reaction.users, clientId)}>
                  <motion.button
                    layout
                    type="button"
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    whileTap={{ scale: 0.88 }}
                    transition={{ type: "spring", stiffness: 600, damping: 28 }}
                    onClick={() => {
                      vibrate(8);
                      react(message, reaction.emoji);
                    }}
                    aria-pressed={active}
                    aria-label={`${reaction.emoji} ${reaction.users.length}, ${whoReacted(reaction.users, clientId)}`}
                    className={cn(
                      "relative z-[1] flex h-7 items-center gap-1 rounded-full pl-1.5 pr-2 shadow-[0_4px_12px_-4px_rgb(0_0_0/0.6)] ring-1 ring-inset backdrop-blur-xl transition-colors",
                      active
                        ? "bg-accent/25 ring-accent/50"
                        : "bg-elevated/95 ring-line-strong hover:bg-raised",
                    )}
                  >
                    <span className="text-[17px] leading-none">{reaction.emoji}</span>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={reaction.users.length}
                        initial={{ y: -8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 8, opacity: 0 }}
                        className={cn("text-xs font-semibold tabular-nums", active ? "text-accent-soft" : "text-muted")}
                      >
                        {reaction.users.length}
                      </motion.span>
                    </AnimatePresence>
                  </motion.button>
                </Tip>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
