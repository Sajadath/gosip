"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Eye, MonitorPlay, Radio, Volume2 } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClass } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { Spinner } from "@/components/ui/Spinner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { streamApi } from "@/features/chat/api";

export function StreamsHub() {
  const { data, isPending } = useQuery({
    queryKey: ["streams", "all"],
    queryFn: () => streamApi.listAll(),
    refetchInterval: 5_000,
  });

  const streams = data?.streams ?? [];

  return (
    <main className="tg-wallpaper flex min-h-dvh flex-col">
      <header className="relative z-[1] mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/chat" className={buttonClass({ variant: "ghost", size: "icon" })} aria-label="Back to chat">
            <ArrowLeft aria-hidden="true" />
          </Link>
          <div className="flex items-center gap-2">
            <LogoMark className="size-8" />
            <span className="text-base font-semibold tracking-tight text-ink">Live Streams</span>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <div className="relative z-[1] mx-auto w-full max-w-4xl flex-1 px-4 pb-12 pt-4 sm:px-6">
        {isPending ? (
          <div className="flex justify-center py-20">
            <Spinner className="size-6 text-accent-text" />
          </div>
        ) : streams.length === 0 ? (
          <div className="tg-island mx-auto max-w-md rounded-[24px] p-8 text-center">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-accent-subtle text-accent-text">
              <Radio className="size-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-lg font-semibold text-ink">No live streams right now</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Open any group or direct chat and click the Go Live button in the header to share your screen and audio.
            </p>
            <div className="mt-6 flex justify-center">
              <Link href="/chat" className={buttonClass({ variant: "primary" })}>
                <MonitorPlay className="size-4" aria-hidden="true" /> Open chats
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {streams.map((stream) => (
              <Link
                key={stream.id}
                href={stream.roomHref || "/chat"}
                className="tg-island group flex flex-col gap-3 rounded-[22px] p-4 transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <span className="size-1.5 animate-pulse rounded-full bg-white" />
                    LIVE
                  </span>
                  <div className="flex items-center gap-2 text-xs text-subtle">
                    {stream.hasAudio && <Volume2 className="size-3.5 text-accent-text" aria-hidden="true" />}
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="size-3.5" aria-hidden="true" /> {stream.viewers.length} watching
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Avatar name={stream.hostName} src={stream.hostAvatarUrl} className="size-12 ring-2 ring-rose-500/70" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-ink" dir="auto">
                      {stream.title}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {stream.hostName} · in {stream.roomTitle || "Chat"}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <span className={buttonClass({ variant: "primary", size: "sm" })}>
                    <MonitorPlay className="size-3.5" aria-hidden="true" /> Join in chat
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
