import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      animate: [{ animate: ["fade-in", "fade-out", "pop-in", "pop-out", "sheet-in", "typing", "shimmer", "highlight", "aurora"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
