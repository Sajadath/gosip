"use client";

import { AnimatePresence, motion } from "motion/react";
import { AppleEmoji } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { Tip } from "@/components/ui/Tip";
import { useAuth } from "@/features/auth/store";
import { vibrate } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, TRANSITION_COLLAPSE } from "@/lib/motion";
import type { Message, ReactionUser, Room } from "@/shared/chat";
import { useToggleReaction } from "../../hooks/useReactions";

function whoReacted(users: ReactionUser[], clientId: string) {
  const names = users.map((user) => (user.id === clientId ? "You" : user.name));
  const mineFirst = [...names.filter((name) => name === "You"), ...names.filter((name) => name !== "You")];
  if (mineFirst.length <= 3) return mineFirst.join(", ").replace(/, ([^,]*)$/, " and $1");
  return `${mineFirst.slice(0, 2).join(", ")} and ${mineFirst.length - 2} others`;
}

export function ReactionChips({ room, message, mine }: { room: Room; message: Message; mine: boolean }) {
  const { user } = useAuth();
  const clientId = user?.id ?? "";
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
          transition={TRANSITION_COLLAPSE}
          className="overflow-hidden"
        >
          <div className={cn("flex max-w-full flex-wrap gap-1 px-0.5 pt-1", mine ? "justify-end" : "justify-start")}>
            <AnimatePresence initial={false}>
              {reactions.map((reaction) => {
                const active = reaction.users.some((user) => user.id === clientId);
                const showAvatars = reaction.users.length <= 3;
                return (
                  <Tip key={reaction.emoji} label={whoReacted(reaction.users, clientId)}>
                    <motion.button
                      layout
                      type="button"
                      initial={{ opacity: 0, scale: 0.65 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.65 }}
                      whileHover={{ scale: 1.06 }}
                      whileTap={{ scale: 0.88 }}
                      transition={SPRING_BOUNCY}
                      onClick={() => {
                        vibrate(8);
                        react(message, reaction.emoji);
                      }}
                      aria-pressed={active}
                      aria-label={`${reaction.emoji} ${reaction.users.length}, ${whoReacted(reaction.users, clientId)}`}
                      className={cn(
                        "flex h-7 items-center gap-1.5 rounded-full pl-2 pr-2 shadow-sm transition-colors duration-100",
                        active
                          ? "bg-accent text-accent-ink"
                          : "border border-line bg-surface/95 text-ink hover:bg-surface",
                      )}
                    >
                      <AppleEmoji emoji={reaction.emoji} size={16} decorative />
                      {showAvatars ? (
                        <span className="flex -space-x-0.5">
                          {reaction.users.map((user) => (
                            <span
                              key={user.id}
                              className={cn(
                                "flex rounded-full ring-[1.5px]",
                                active ? "ring-accent" : "ring-surface",
                              )}
                            >
                              <Avatar name={user.name} src={user.avatarUrl} className="size-[18px] text-[7.5px]" />
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold tabular-nums">{reaction.users.length}</span>
                      )}
                    </motion.button>
                  </Tip>
                );
              })}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
