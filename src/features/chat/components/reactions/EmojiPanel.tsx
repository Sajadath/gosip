"use client";

import { EmojiPicker } from "frimousse";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export function EmojiPanel({
  onSelect,
  autoFocus,
  columns = 8,
  className,
}: {
  onSelect: (emoji: string) => void;
  autoFocus?: boolean;
  columns?: number;
  className?: string;
}) {
  return (
    <EmojiPicker.Root
      onEmojiSelect={({ emoji }) => onSelect(emoji)}
      columns={columns}
      emojibaseUrl="/emojibase"
      className={cn("isolate flex h-[22rem] w-fit flex-col", className)}
    >
      <div className="flex items-center gap-1.5 p-2 pb-1">
        <EmojiPicker.Search
          autoFocus={autoFocus}
          placeholder="Search emoji"
          className="h-9 min-w-0 flex-1 rounded-xl bg-white/[0.06] px-3 text-sm outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-accent/40"
        />
        <EmojiPicker.SkinToneSelector
          aria-label="Change skin tone"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl text-lg transition hover:bg-white/[0.08]"
        />
      </div>
      <EmojiPicker.Viewport className="relative flex-1 outline-none [scrollbar-width:thin]">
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
              <div {...props} className="bg-elevated px-3 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-subtle">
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
                className="flex size-9 items-center justify-center rounded-xl text-[22px] transition-transform data-[active]:scale-110 data-[active]:bg-white/[0.08]"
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
                <span className="text-lg">{emoji.emoji}</span>
                <span className="truncate capitalize">{emoji.label}</span>
              </>
            ) : (
              "Pick a reaction"
            )}
          </div>
        )}
      </EmojiPicker.ActiveEmoji>
    </EmojiPicker.Root>
  );
}
