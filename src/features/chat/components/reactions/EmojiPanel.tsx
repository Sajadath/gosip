"use client";

import { EmojiPicker } from "frimousse";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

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
  return (
    <EmojiPicker.Root
      onEmojiSelect={({ emoji }) => onSelect(emoji)}
      columns={columns}
      emojibaseUrl="/emojibase"
      className={cn("isolate flex h-[22rem] w-fit flex-col bg-elevated/95", className)}
    >
      <div className="flex items-center gap-1.5 border-b border-line p-2">
        <EmojiPicker.Search
          autoFocus={autoFocus}
          placeholder="Search emoji…"
          aria-label="Search emoji"
          className="h-9 min-w-0 flex-1 rounded-full bg-input-pill px-3.5 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:bg-surface focus:ring-accent"
        />
        <EmojiPicker.SkinToneSelector
          aria-label="Change skin tone"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-lg transition-colors hover:bg-raised"
        />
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
              <div {...props} className="bg-elevated px-3 pb-1 pt-2.5 text-xs font-medium text-subtle">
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
                className="flex size-9 items-center justify-center rounded-lg text-[21px] transition-transform duration-100 data-[active]:scale-110 data-[active]:bg-raised"
              >
                {emoji.emoji}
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
                <span className="text-base">{emoji.emoji}</span>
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
