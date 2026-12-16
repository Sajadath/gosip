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
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-scrim backdrop-blur-[3px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className="tg-glass fixed inset-x-0 bottom-0 z-[101] flex justify-center overscroll-contain rounded-t-[24px] pb-safe outline-none data-[state=open]:animate-sheet-in data-[state=closed]:animate-sheet-out sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[24px] sm:pb-0 sm:data-[state=open]:animate-pop-in sm:data-[state=closed]:animate-pop-out"
        >
          <Dialog.Title className="sr-only">
            {message ? `React to ${message.sender.name}'s message` : "React"}
          </Dialog.Title>
          <div className="flex w-full flex-col items-center">
            <span aria-hidden="true" className="mt-2.5 h-1 w-9 rounded-full bg-line-strong sm:hidden" />
            <EmojiPanel
              columns={8}
              emptyHint="Pick a reaction"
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
