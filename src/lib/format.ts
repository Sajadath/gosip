const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long" });
const fullDateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" });
const fullDateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "short" });

export function formatTime(iso: string) {
  return timeFormat.format(new Date(iso));
}

export function formatFullDateTime(iso: string) {
  return fullDateTimeFormat.format(new Date(iso));
}

const relativeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "long" });

/** "just now", "5 minutes ago", "yesterday", then a plain date past a week. */
export function formatRelative(iso: string, now = Date.now()) {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return relativeFormat.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return relativeFormat.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86_400) return relativeFormat.format(Math.round(seconds / 86_400), "day");
  return dateFormat.format(new Date(iso));
}

export function dayKey(iso: string) {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function formatDayLabel(iso: string, now = new Date()) {
  const date = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOfToday - startOfDate) / 86_400_000);

  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7) return weekdayFormat.format(date);
  if (date.getFullYear() === now.getFullYear()) return dateFormat.format(date);
  return fullDateFormat.format(date);
}

export function hashString(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i++) hash = (Math.imul(31, hash) + value.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

const SENDER_COLORS = [
  "text-[var(--sender-0)]",
  "text-[var(--sender-1)]",
  "text-[var(--sender-2)]",
  "text-[var(--sender-3)]",
  "text-[var(--sender-4)]",
  "text-[var(--sender-5)]",
  "text-[var(--sender-6)]",
  "text-[var(--sender-7)]",
];

const AVATAR_TONES = [
  "from-[#9a86f2] to-[#745fd9]",
  "from-[#4ea4f5] to-[#2875cc]",
  "from-[#3ec4b6] to-[#13857b]",
  "from-[#f29f3d] to-[#c96f12]",
  "from-[#f06584] to-[#c42f55]",
  "from-[#47c778] to-[#1c8a4c]",
  "from-[#e678c4] to-[#b54896]",
  "from-[#ed7a4c] to-[#bf4c24]",
];

export function senderColor(name: string) {
  return SENDER_COLORS[hashString(name) % SENDER_COLORS.length];
}

export function avatarTone(name: string) {
  return AVATAR_TONES[hashString(name) % AVATAR_TONES.length];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? [...parts[0]].slice(0, 2) : [[...parts[0]][0], [...parts[1]][0]];
  return letters.join("").toUpperCase();
}

const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*\s*){1,3}$/u;

export function isEmojiOnly(text: string) {
  return text.length <= 32 && EMOJI_ONLY.test(text.trim());
}
