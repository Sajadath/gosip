"use client";

import { useAuth } from "@/features/auth/store";
import type { ChatBackground, ChatBgPreset } from "@/shared/chat";

export interface ChatBgPresetMeta {
  id: Exclude<ChatBgPreset, "custom">;
  label: string;
  preview: string;
  darkBackground: string;
  lightBackground: string;
}

export const CHAT_BG_PRESETS: ChatBgPresetMeta[] = [
  {
    id: "default",
    label: "Default Silk",
    preview:
      "radial-gradient(circle at 20% 20%, rgba(135,116,225,0.45), transparent 60%), radial-gradient(circle at 80% 80%, rgba(92,155,220,0.35), transparent 60%), #15141c",
    darkBackground: "",
    lightBackground: "",
  },
  {
    id: "aurora",
    label: "Northern Aurora",
    preview:
      "radial-gradient(ellipse at 18% 18%, rgba(139,92,246,0.52), transparent 55%), radial-gradient(ellipse at 85% 24%, rgba(20,184,166,0.38), transparent 55%), radial-gradient(ellipse at 52% 90%, rgba(99,102,241,0.32), transparent 60%), #0e101a",
    darkBackground:
      "radial-gradient(ellipse 75% 58% at 15% 15%, rgba(139,92,246,0.28), transparent 65%), radial-gradient(ellipse 68% 52% at 88% 22%, rgba(20,184,166,0.22), transparent 62%), radial-gradient(ellipse 64% 58% at 50% 92%, rgba(99,102,241,0.22), transparent 65%), linear-gradient(160deg, #0d0f18 0%, #101420 50%, #0d1219 100%)",
    lightBackground:
      "radial-gradient(ellipse 75% 58% at 15% 15%, rgba(139,92,246,0.18), transparent 65%), radial-gradient(ellipse 68% 52% at 88% 22%, rgba(20,184,166,0.16), transparent 62%), radial-gradient(ellipse 64% 58% at 50% 92%, rgba(99,102,241,0.14), transparent 65%), linear-gradient(160deg, #f2effb 0%, #eef6f7 52%, #eef1fb 100%)",
  },
  {
    id: "ocean",
    label: "Deep Ocean",
    preview:
      "radial-gradient(ellipse at 20% 25%, rgba(14,165,233,0.48), transparent 58%), radial-gradient(ellipse at 82% 82%, rgba(37,99,235,0.42), transparent 60%), #0a1424",
    darkBackground:
      "radial-gradient(ellipse 72% 56% at 18% 20%, rgba(14,165,233,0.24), transparent 64%), radial-gradient(ellipse 66% 58% at 84% 82%, rgba(37,99,235,0.24), transparent 64%), linear-gradient(165deg, #09111f 0%, #0b1626 55%, #091321 100%)",
    lightBackground:
      "radial-gradient(ellipse 72% 56% at 18% 20%, rgba(14,165,233,0.17), transparent 64%), radial-gradient(ellipse 66% 58% at 84% 82%, rgba(37,99,235,0.15), transparent 64%), linear-gradient(165deg, #ebf5fc 0%, #eaf1fb 55%, #edf6fb 100%)",
  },
  {
    id: "sunset",
    label: "Warm Dusk",
    preview:
      "radial-gradient(ellipse at 18% 22%, rgba(244,63,94,0.45), transparent 58%), radial-gradient(ellipse at 82% 76%, rgba(245,158,11,0.34), transparent 58%), radial-gradient(ellipse at 55% 45%, rgba(168,85,247,0.30), transparent 62%), #1a1118",
    darkBackground:
      "radial-gradient(ellipse 70% 54% at 16% 18%, rgba(244,63,94,0.22), transparent 64%), radial-gradient(ellipse 66% 56% at 84% 78%, rgba(245,158,11,0.17), transparent 64%), radial-gradient(ellipse 56% 52% at 54% 44%, rgba(168,85,247,0.18), transparent 64%), linear-gradient(160deg, #171017 0%, #1c1319 55%, #16111a 100%)",
    lightBackground:
      "radial-gradient(ellipse 70% 54% at 16% 18%, rgba(244,63,94,0.14), transparent 64%), radial-gradient(ellipse 66% 56% at 84% 78%, rgba(245,158,11,0.14), transparent 64%), radial-gradient(ellipse 56% 52% at 54% 44%, rgba(168,85,247,0.13), transparent 64%), linear-gradient(160deg, #fbf0f2 0%, #fbf3ed 55%, #f6effa 100%)",
  },
  {
    id: "emerald",
    label: "Emerald Mist",
    preview:
      "radial-gradient(ellipse at 22% 22%, rgba(16,185,129,0.44), transparent 58%), radial-gradient(ellipse at 82% 80%, rgba(6,182,212,0.32), transparent 58%), #0c1714",
    darkBackground:
      "radial-gradient(ellipse 72% 58% at 20% 20%, rgba(16,185,129,0.22), transparent 64%), radial-gradient(ellipse 64% 58% at 84% 82%, rgba(6,182,212,0.18), transparent 64%), linear-gradient(160deg, #0a1412 0%, #0d1816 55%, #0a1415 100%)",
    lightBackground:
      "radial-gradient(ellipse 72% 58% at 20% 20%, rgba(16,185,129,0.15), transparent 64%), radial-gradient(ellipse 64% 58% at 84% 82%, rgba(6,182,212,0.13), transparent 64%), linear-gradient(160deg, #edf8f4 0%, #edf7f6 55%, #eef6f7 100%)",
  },
  {
    id: "obsidian",
    label: "Pure Minimal",
    preview: "linear-gradient(180deg, #16161b 0%, #101014 100%)",
    darkBackground: "linear-gradient(180deg, #141418 0%, #0f0f13 100%)",
    lightBackground: "linear-gradient(180deg, #f3f4f7 0%, #eceef3 100%)",
  },
];

export function ChatBackgroundSurface({ bg }: { bg: ChatBackground }) {
  if (bg.preset === "custom" && bg.imageUrl) {
    return (
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={bg.imageUrl}
          alt=""
          className="size-full object-cover transition-[filter,transform] duration-200"
          style={{
            filter: bg.blur > 0 ? `blur(${bg.blur}px)` : undefined,
            transform: bg.blur > 0 ? "scale(1.06)" : undefined,
          }}
        />
        <div
          className="absolute inset-0 bg-black transition-opacity duration-200"
          style={{ opacity: Math.max(0, Math.min(0.85, bg.dim / 100)) }}
        />
      </div>
    );
  }

  if (bg.preset === "default") return null;

  const meta = CHAT_BG_PRESETS.find((p) => p.id === bg.preset);
  if (!meta) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 hidden dark:block" style={{ background: meta.darkBackground }} />
      <div className="absolute inset-0 block dark:hidden" style={{ background: meta.lightBackground }} />
    </div>
  );
}

/** Renders the logged-in user's saved custom chat background across the chat viewport. */
export function ChatBackgroundLayer() {
  const { user } = useAuth();
  const bg = user?.chatBackground;
  if (!bg || bg.preset === "default") return null;
  return <ChatBackgroundSurface bg={bg} />;
}
