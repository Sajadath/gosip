"use client";

import { Dialog } from "radix-ui";
import type { Room } from "@/shared/chat";
import { useToggleReaction } from "../../hooks/useReactions";
import { useRoomUi } from "../../stores/room";
import { EmojiPanel } from "./EmojiPanel";

/** Full emoji picker as a bottom sheet, opened from a message's long-press menu. */
export function EmojiSheet({ room }: { room: Room }) {
  const message = useRoomUi((state) => state.pickerFor);
  const openPicker = useRoomUi((state) => state.openPicker);
  const react = useToggleReaction(room);

  return (
    <Dialog.Root open={!!message} onOpenChange={(open) => !open && openPicker(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[101] flex justify-center rounded-t-[28px] bg-elevated pb-safe shadow-[0_-24px_80px_-16px_rgb(0_0_0/0.8)] ring-1 ring-line-strong outline-none data-[state=open]:animate-sheet-in data-[state=closed]:animate-fade-out sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:pb-0"
        >
          <Dialog.Title className="sr-only">
            {message ? `React to ${message.sender.name}'s message` : "React"}
          </Dialog.Title>
          <div className="flex w-full flex-col items-center">
            <span aria-hidden className="mt-2.5 h-1 w-10 rounded-full bg-white/15 sm:hidden" />
            <EmojiPanel
              columns={8}
              className="h-[min(26rem,62dvh)]"
              onSelect={(emoji) => {
                if (message) react(message, emoji);
                openPicker(null);
              }}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
