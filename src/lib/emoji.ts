/**
 * Utilities for parsing Unicode emoji sequences (including ZWJ families, skin tones,
 * country/subdivision flags, keycaps, and Unicode 16.0 iOS emojis) and resolving
 * them to self-hosted Apple Color Emoji 64px PNG artwork.
 */

const EMOJI_SEQUENCE_RE =
  /(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}[\u{E0020}-\u{E007E}]+\u{E007F}|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)/gu;

export interface EmojiSegment {
  type: "text" | "emoji";
  value: string;
}

/** Converts a Unicode emoji grapheme into the hyphenated lowercase hex filename used by emoji-datasource-apple. */
export function emojiToUnified(emoji: string): string {
  const parts: string[] = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    parts.push(cp.toString(16).padStart(4, "0"));
  }
  return parts.join("-");
}

/** Returns the self-hosted Apple iOS emoji image URL for a Unicode emoji sequence. */
export function appleEmojiUrl(emoji: string): string {
  return `/api/emoji/${emojiToUnified(emoji)}`;
}

/** Splits arbitrary text into alternating plain-text and Apple emoji segments without losing characters. */
export function splitEmojiSegments(text: string): EmojiSegment[] {
  if (!text) return [];
  EMOJI_SEQUENCE_RE.lastIndex = 0;
  const segments: EmojiSegment[] = [];
  let cursor = 0;

  let match: RegExpExecArray | null;
  while ((match = EMOJI_SEQUENCE_RE.exec(text)) !== null) {
    if (match.index > cursor) {
      segments.push({ type: "text", value: text.slice(cursor, match.index) });
    }
    segments.push({ type: "emoji", value: match[0] });
    cursor = match.index + match[0].length;
  }

  if (cursor < text.length) {
    segments.push({ type: "text", value: text.slice(cursor) });
  }
  return segments;
}
