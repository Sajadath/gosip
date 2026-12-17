"use client";

import { Plus } from "lucide-react";
import { motion } from "motion/react";
import { AppleEmoji } from "@/components/ui/AppleEmoji";
import { useAuth } from "@/features/auth/store";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY } from "@/lib/motion";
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
  const { user } = useAuth();
  const clientId = user?.id ?? "";
  const emojis = useQuickReactions();

  return (
    <div className="flex items-center gap-0.5 p-1">
      {emojis.map((emoji, index) => (
        <motion.button
          key={emoji}
          type="button"
          initial={{ opacity: 0, scale: 0.6, y: 4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ ...SPRING_BOUNCY, delay: index * 0.02 }}
          whileHover={{ scale: 1.22, y: -2 }}
          whileTap={{ scale: 0.88 }}
          onClick={() => onPick(emoji)}
          aria-label={`React with ${emoji}`}
          aria-pressed={hasReacted(message, emoji, clientId)}
          className={cn(
            "flex size-9 items-center justify-center rounded-full transition-colors hover:bg-raised",
            hasReacted(message, emoji, clientId) && "bg-accent-subtle ring-1 ring-inset ring-accent-text/45",
          )}
        >
          <AppleEmoji emoji={emoji} size={23} decorative />
        </motion.button>
      ))}
      <button
        type="button"
        onClick={onMore}
        aria-label="More reactions"
        className="ml-0.5 flex size-8 items-center justify-center rounded-full bg-raised text-muted transition-colors hover:text-ink"
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
