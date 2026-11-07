"use client";

import { Plus } from "lucide-react";
import { motion } from "motion/react";
import { useIdentity } from "@/features/identity/store";
import { cn } from "@/lib/cn";
import type { Message } from "@/shared/chat";
import { hasReacted } from "../../hooks/useReactions";
import { quickReactions, useEmojiPrefs } from "../../stores/emoji";

export function useQuickReactions() {
  const recent = useEmojiPrefs((state) => state.recent);
  return quickReactions(recent);
}

export function QuickReactions({
  message,
  onPick,
  onMore,
}: {
  message: Message;
  onPick: (emoji: string) => void;
  onMore: () => void;
}) {
  const clientId = useIdentity((state) => state.clientId);
  const emojis = useQuickReactions();

  return (
    <div className="flex items-center gap-0.5 p-1">
      {emojis.map((emoji, index) => (
        <motion.button
          key={emoji}
          type="button"
          initial={{ opacity: 0, scale: 0.4, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 520, damping: 24, delay: index * 0.025 }}
          whileHover={{ scale: 1.22, y: -2 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => onPick(emoji)}
          aria-label={`React with ${emoji}`}
          aria-pressed={hasReacted(message, emoji, clientId)}
          className={cn(
            "flex size-10 items-center justify-center rounded-full text-[24px] leading-none",
            hasReacted(message, emoji, clientId) && "bg-accent/20 ring-1 ring-inset ring-accent/40",
          )}
        >
          {emoji}
        </motion.button>
      ))}
      <button
        type="button"
        onClick={onMore}
        aria-label="More reactions"
        className="ml-0.5 flex size-9 items-center justify-center rounded-full bg-white/[0.06] text-muted transition hover:bg-white/[0.12] hover:text-ink"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
