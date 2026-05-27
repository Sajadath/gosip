import { toast } from "react-toastify";

function getExtension(filename: string) {
  return filename.split(".").pop()?.toLowerCase() || "";
}

export function fileType(filename: string) {
  const ext = getExtension(filename).toLowerCase();

  const imageExtensions = [
    "jpg",
    "jpeg",
    "png",
    "gif",
    "bmp",
    "webp",
    "svg",
    "jfif",
  ];
  const audioExtensions = ["mp3", "wav", "ogg", "m4a", "aac", "flac"];
  const videoExtensions = ["mp4", "mov", "avi", "mkv", "webm", "flv"];

  if (imageExtensions.includes(ext)) return "img";
  if (audioExtensions.includes(ext)) return "audio";
  if (videoExtensions.includes(ext)) return "video";

  return "unknown";
}

export function parseUtcFromIso(iso: string): {
  hour: number;
  minute: number;
  day: number;
  month: number;
  year: number;
  iso: string;
} {
  const d = new Date(iso);

  const hour = d.getHours();
  const minute = d.getMinutes();
  const day = d.getDate();
  const month = d.getMonth() + 1;
  const year = d.getFullYear();

  return { hour, minute, day, month, year, iso };
}

export function getMonthName(num: number) {
  return new Date(2026, num - 1).toLocaleString("en-US", { month: "long" });
}

export const globalHandlePaste = (
  e: ClipboardEvent,
  setSelectedFiles: (files: File[] | ((prev: File[]) => File[])) => void,
) => {
  if (!e.clipboardData) return;
  const items = e.clipboardData.items;

  if (!items || items.length === 0) return;

  const MAX_SIZE = 500 * 1024 * 1024;
  const pastedFiles: File[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];

    if (item.kind === "file") {
      const file = item.getAsFile();
      if (!file) continue;

      if (file.size > MAX_SIZE) {
        toast.error(`File "${file.name}" is too large. Max size is 500MB.`);
        continue;
      }

      pastedFiles.push(file);
    }
  }

  if (pastedFiles.length > 0) {
    setSelectedFiles((prev) => [...prev, ...pastedFiles]);
    e.preventDefault();
  }
};
