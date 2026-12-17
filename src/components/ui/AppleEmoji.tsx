"use client";

import { Fragment, memo, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { appleEmojiUrl, emojiToUnified, splitEmojiSegments } from "@/lib/emoji";

/** Remembers any unknown/unmapped sequences so fallback is instant with zero repeated 404s. */
const failedCodes = new Set<string>();

export const AppleEmoji = memo(function AppleEmoji({
  emoji,
  size = 20,
  decorative = false,
  className,
}: {
  emoji: string;
  size?: number;
  decorative?: boolean;
  className?: string;
}) {
  const code = useMemo(() => emojiToUnified(emoji), [emoji]);
  const [failed, setFailed] = useState(() => failedCodes.has(code));

  if (failed || !code) {
    return (
      <span
        aria-hidden={decorative || undefined}
        className={cn("inline-block leading-none", decorative && "select-none", className)}
        style={{ fontSize: size, lineHeight: 1 }}
      >
        {emoji}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={appleEmojiUrl(emoji)}
      alt={emoji}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      aria-hidden={decorative || undefined}
      onError={() => {
        failedCodes.add(code);
        setFailed(true);
      }}
      className={cn(
        "inline-block shrink-0 object-contain",
        decorative ? "pointer-events-none select-none align-middle" : "select-text align-[-0.2em]",
        className,
      )}
      style={{ width: size, height: size }}
    />
  );
});

/** Renders any string with every Unicode emoji swapped to crisp Apple iOS emoji artwork while preserving copyable Unicode alt text. */
export const EmojiText = memo(function EmojiText({
  text,
  emojiSize = 19,
  emojiClassName,
}: {
  text: string;
  emojiSize?: number;
  emojiClassName?: string;
}) {
  const segments = useMemo(() => splitEmojiSegments(text), [text]);
  if (segments.length === 0) return null;
  if (segments.length === 1 && segments[0].type === "text") return <>{text}</>;

  return (
    <>
      {segments.map((segment, index) =>
        segment.type === "emoji" ? (
          <AppleEmoji
            key={index}
            emoji={segment.value}
            size={emojiSize}
            className={cn("mx-[0.04em]", emojiClassName)}
          />
        ) : (
          <Fragment key={index}>{segment.value}</Fragment>
        ),
      )}
    </>
  );
});
