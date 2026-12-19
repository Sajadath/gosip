"use client";

import { RotateCw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_SNAPPY } from "@/lib/motion";
import type { MediaLoadStatus } from "../../stores/mediaLoader";

const DOTS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * 360) / 12;
  const rad = ((angle - 90) * Math.PI) / 180;
  return {
    cx: 28 + Math.cos(rad) * 19,
    cy: 28 + Math.sin(rad) * 19,
    opacity: 0.22 + ((i + 1) / 12) * 0.65,
  };
});

/**
 * Telegram-style circular media loader button:
 * - Idle: translucent dark circle with white download arrow
 * - Connecting / indeterminate: morphs to X with rotating 12-dot ring
 * - Loading with real bytes: morphs to X with real data-driven white circular progress arc
 * - Error: retry icon
 */
export function MediaDownloadButton({
  status,
  progress,
  size = "lg",
  tone = "overlay",
  className,
}: {
  status: MediaLoadStatus;
  /** Real download progress 0..1 (or null while connecting / unknown total size). */
  progress: number | null;
  size?: "lg" | "sm";
  /** "overlay" = dark frosted circle over photo/video; "accent" / "mine" = for voice & file bubbles. */
  tone?: "overlay" | "accent" | "mine";
  className?: string;
}) {
  const isLoading = status === "loading";
  const isError = status === "error";
  const hasRealProgress = isLoading && progress !== null && progress > 0;

  const radius = 22.5;
  const circumference = 2 * Math.PI * radius;
  const clamped = hasRealProgress ? Math.max(0.05, Math.min(1, progress)) : 0;
  const dashOffset = circumference * (1 - clamped);

  const dims = size === "lg" ? "size-14" : "size-[42px]";

  const toneClasses =
    tone === "overlay"
      ? "bg-black/48 text-white backdrop-blur-[4px] shadow-md group-hover/media:bg-black/62"
      : tone === "mine"
        ? "bg-white text-accent hover:bg-white/92"
        : "bg-accent text-accent-ink hover:bg-accent-hover";

  const strokeColor = tone === "mine" ? "var(--accent)" : "#ffffff";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center rounded-full transition-[background-color,transform] duration-150",
        dims,
        toneClasses,
        className,
      )}
    >
      {/* Rotating 12-dot ring while waiting for first bytes / indeterminate */}
      {isLoading && !hasRealProgress && (
        <svg
          viewBox="0 0 56 56"
          aria-hidden="true"
          className="tg-loader-spin pointer-events-none absolute inset-0 size-full"
        >
          {DOTS.map((dot, idx) => (
            <circle
              key={idx}
              cx={dot.cx}
              cy={dot.cy}
              r={1.7}
              fill={strokeColor}
              opacity={dot.opacity}
            />
          ))}
        </svg>
      )}

      {/* Real data-driven circular progress arc */}
      {hasRealProgress && (
        <svg
          viewBox="0 0 56 56"
          aria-hidden="true"
          className="tg-loader-spin-slow pointer-events-none absolute inset-0 size-full"
        >
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeOpacity={0.18}
            strokeWidth={3}
          />
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 28 28)"
            style={{ transition: "stroke-dashoffset 90ms linear" }}
          />
        </svg>
      )}

      {/* Center morphing icon: Download arrow <-> Cancel X <-> Retry */}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={isLoading ? "cancel" : isError ? "error" : "download"}
          initial={{ scale: 0.55, opacity: 0, rotate: isLoading ? -45 : 0 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          exit={{ scale: 0.55, opacity: 0, rotate: isLoading ? 45 : 0 }}
          transition={SPRING_SNAPPY}
          className="relative z-[1] flex items-center justify-center"
        >
          {isLoading ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className={size === "lg" ? "size-5" : "size-4"}
            >
              <path
                d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
              />
            </svg>
          ) : isError ? (
            <RotateCw className={size === "lg" ? "size-5" : "size-4"} aria-hidden="true" />
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className={size === "lg" ? "size-6" : "size-[19px]"}
            >
              <path
                d="M12 4.5V15.5M12 15.5L7.5 11M12 15.5L16.5 11M5.5 19H18.5"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
