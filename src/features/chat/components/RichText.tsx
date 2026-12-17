"use client";

import { Fragment } from "react";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { cn } from "@/lib/cn";

const URL_PATTERN = /(https?:\/\/[^\s<>"]+[^\s<>".,:;!?)\]'])/gi;

export function RichText({
  text,
  mine,
  bare,
}: {
  text: string;
  mine?: boolean;
  bare?: boolean;
}) {
  if (bare) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <EmojiText text={text} emojiSize={48} emojiClassName="!mx-0 !align-middle drop-shadow-sm" />
      </span>
    );
  }

  const parts = text.split(URL_PATTERN);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <a
            key={index}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow"
            onClick={(event) => event.stopPropagation()}
            className={cn(
              "break-all font-medium underline underline-offset-2 transition-colors",
              mine
                ? "text-white decoration-white/60 hover:decoration-white"
                : "text-accent-text decoration-accent-text/45 hover:decoration-accent-text",
            )}
          >
            {part}
          </a>
        ) : (
          <Fragment key={index}>
            <EmojiText text={part} emojiSize={20} />
          </Fragment>
        ),
      )}
    </>
  );
}
