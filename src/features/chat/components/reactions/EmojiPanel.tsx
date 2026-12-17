"use client";

import { EmojiPicker, type SkinTone } from "frimousse";
import { useState } from "react";
import { AppleEmoji } from "@/components/ui/AppleEmoji";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

const SKIN_TONES: { tone: SkinTone; emoji: string; label: string }[] = [
  { tone: "none", emoji: "✋", label: "Default skin tone" },
  { tone: "light", emoji: "✋🏻", label: "Light skin tone" },
  { tone: "medium-light", emoji: "✋🏼", label: "Medium-light skin tone" },
  { tone: "medium", emoji: "✋🏽", label: "Medium skin tone" },
  { tone: "medium-dark", emoji: "✋🏾", label: "Medium-dark skin tone" },
  { tone: "dark", emoji: "✋🏿", label: "Dark skin tone" },
];

export function EmojiPanel({
  onSelect,
  autoFocus,
  columns = 8,
  emptyHint = "Pick an emoji",
  className,
}: {
  onSelect: (emoji: string) => void;
  autoFocus?: boolean;
  columns?: number;
  emptyHint?: string;
  className?: string;
}) {
  const [toneIndex, setToneIndex] = useState(0);
  const currentTone = SKIN_TONES[toneIndex];

  return (
    <EmojiPicker.Root
      onEmojiSelect={({ emoji }) => onSelect(emoji)}
      columns={columns}
      skinTone={currentTone.tone}
      emojiVersion={16}
      emojibaseUrl="/emojibase"
      className={cn("isolate flex h-[22rem] w-fit max-w-full flex-col bg-elevated/95", className)}
    >
      <div className="flex items-center gap-1.5 border-b border-line p-2">
        <EmojiPicker.Search
          autoFocus={autoFocus}
          placeholder="Search emoji…"
          aria-label="Search emoji"
          className="h-9 min-w-0 flex-1 rounded-full bg-input-pill px-3.5 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:bg-surface focus:ring-accent"
        />
        <button
          type="button"
          onClick={() => setToneIndex((prev) => (prev + 1) % SKIN_TONES.length)}
          title={currentTone.label}
          aria-label={`Change skin tone (${currentTone.label})`}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-input-pill transition-transform duration-100 hover:bg-raised active:scale-90"
        >
          <AppleEmoji emoji={currentTone.emoji} size={22} decorative />
        </button>
      </div>
      <EmojiPicker.Viewport className="relative flex-1 outline-none">
        <EmojiPicker.Loading className="absolute inset-0 flex items-center justify-center text-muted">
          <Spinner className="size-5" />
        </EmojiPicker.Loading>
        <EmojiPicker.Empty className="absolute inset-0 flex items-center justify-center text-sm text-subtle">
          No emoji found
        </EmojiPicker.Empty>
        <EmojiPicker.List
          className="select-none pb-2"
          components={{
            CategoryHeader: ({ category, ...props }) => (
              <div {...props} className="bg-elevated/95 px-3 pb-1 pt-2.5 text-xs font-medium text-subtle backdrop-blur-sm">
                {category.label}
              </div>
            ),
            Row: ({ children, ...props }) => (
              <div {...props} className="scroll-my-1.5 px-1.5">
                {children}
              </div>
            ),
            Emoji: ({ emoji, ...props }) => (
              <button
                {...props}
                className="flex size-9 items-center justify-center rounded-xl transition-transform duration-100 data-[active]:scale-115 data-[active]:bg-raised"
              >
                <AppleEmoji emoji={emoji.emoji} size={24} decorative />
              </button>
            ),
          }}
        />
      </EmojiPicker.Viewport>
      <EmojiPicker.ActiveEmoji>
        {({ emoji }) => (
          <div className="flex h-9 items-center gap-2 border-t border-line px-3 text-xs text-muted">
            {emoji ? (
              <>
                <AppleEmoji emoji={emoji.emoji} size={19} decorative />
                <span className="truncate capitalize">{emoji.label}</span>
              </>
            ) : (
              emptyHint
            )}
          </div>
        )}
      </EmojiPicker.ActiveEmoji>
    </EmojiPicker.Root>
  );
}
