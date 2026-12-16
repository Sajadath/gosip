"use client";

import {
  ArrowDownToLine,
  ArrowRight,
  CheckCheck,
  Download,
  Hash,
  Lock,
  Mic,
  MonitorPlay,
  Paperclip,
  Pause,
  Play,
  Smile,
  SmilePlus,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClass } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { SettingsDialog } from "@/features/auth/SettingsDialog";
import { useAuth } from "@/features/auth/store";
import { useInstallPrompt } from "@/features/pwa/store";
import { PrivateRooms } from "@/features/rooms/PrivateRooms";
import { cn } from "@/lib/cn";
import { senderColor } from "@/lib/format";
import { RELEASES } from "./releases";

const PREVIEW_BARS = [28, 46, 72, 42, 86, 62, 95, 58, 36, 78, 52, 90, 44, 68, 32, 56, 74, 48, 34, 60, 40, 26];

function PreviewTail({ mine }: { mine: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 11 18"
      className={cn(
        "pointer-events-none absolute bottom-0 h-[18px] w-[11px]",
        mine ? "-right-[7px] fill-[var(--bubble-mine)]" : "-left-[7px] -scale-x-100 fill-[var(--bubble-other)]",
      )}
    >
      <path d="M1 0C1 8.5 4.4 14.5 11 18H0V0Z" />
    </svg>
  );
}

function InstallButton({ className }: { className?: string }) {
  const canInstall = useInstallPrompt((state) => !!state.deferred);
  const install = useInstallPrompt((state) => state.install);
  if (!canInstall) return null;
  return (
    <Button size="sm" variant="secondary" onClick={() => void install()} className={className}>
      <Download className="size-3.5" aria-hidden="true" /> Install app
    </Button>
  );
}

function RoomLauncher() {
  const { user, isLoading } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="rounded-[24px] border border-line bg-surface p-5 shadow-md">
        <div className="skeleton h-12 w-full rounded-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-[24px] border border-line bg-surface p-5 shadow-md">
        <p className="text-sm font-medium text-ink">Sign in or create an account to start chatting</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Create groups with custom photos and admin controls, message people directly by @username, and keep Saved
          Messages backed by a real SQLite database.
        </p>
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <Link
            href="/auth?mode=register"
            className={buttonClass({ variant: "primary", size: "lg", className: "group flex-1" })}
          >
            Create account
            <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <Link href="/auth?mode=login" className={buttonClass({ variant: "secondary", size: "lg", className: "flex-1" })}>
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[24px] border border-line bg-surface p-4 shadow-md sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={user.displayName} src={user.avatarUrl} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-subtle">@{user.username}</p>
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-ink" dir="auto">
                {user.displayName}
              </p>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="shrink-0 text-xs font-medium text-accent-text hover:underline"
              >
                Profile
              </button>
            </div>
          </div>
        </div>
        <Link
          href="/chat"
          className={buttonClass({
            variant: "primary",
            size: "lg",
            className: "group w-full sm:w-auto",
          })}
        >
          Open Gosip
          <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <PrivateRooms />
      </div>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}

function RoomPreview() {
  const [liked, setLiked] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(8);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= PREVIEW_BARS.length - 1) {
          setPlaying(false);
          return 0;
        }
        return prev + 1;
      });
    }, 220);
    return () => window.clearInterval(id);
  }, [playing]);

  return (
    <div
      className="tg-wallpaper overflow-hidden rounded-[26px] border border-line-strong shadow-lg"
      aria-label="Sample Gosip room"
    >
      <div className="relative z-[1]">
        {/* Floating translucent header capsule */}
        <div className="px-3 pt-3">
          <div className="tg-glass flex items-center justify-between rounded-full px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white">
                <Hash className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight text-ink">Gosip Lounge</p>
                <p className="flex items-center gap-1.5 text-[11px] text-muted">
                  <span className="size-1.5 rounded-full bg-online" aria-hidden="true" />
                  4 online
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 pr-0.5">
              <Avatar name="Sara" className="size-6 text-[9px]" />
              <Avatar name="Arman" className="size-6 text-[9px]" />
              <Avatar name="Mina" className="size-6 text-[9px]" />
            </div>
          </div>
        </div>

        {/* Messages area */}
        <div className="space-y-3 px-4 py-3.5">
          <div className="flex justify-center">
            <span className="tg-day-pill rounded-full px-3 py-0.5 text-[11px] font-medium">Today</span>
          </div>

          {/* Incoming message + folded-page file with Telegram tail */}
          <div className="flex items-end gap-2.5">
            <Avatar name="Sara" className="size-7 text-[10px]" />
            <div className="max-w-[84%] space-y-1">
              <div className="tg-bubble-shadow rounded-[16px] rounded-bl-[6px] bg-bubble-other px-3 py-2 text-sm text-ink">
                <p className={cn("mb-0.5 text-xs font-semibold", senderColor("Sara"))}>Sara</p>
                <p className="flow-root leading-snug">
                  Dropped the route map and cabin notes here.
                  <span dir="ltr" className="float-end ms-2.5 mt-1 text-[11px] tabular-nums text-subtle">
                    14:18
                  </span>
                </p>
              </div>
              <div className="tg-bubble-shadow relative rounded-[16px] rounded-tl-[6px] rounded-bl-[4px] bg-bubble-other px-2.5 py-2 pr-3">
                <PreviewTail mine={false} />
                <div className="flex items-center gap-2.5">
                  <span className="relative flex size-10 shrink-0 items-center justify-center">
                    <svg viewBox="0 0 40 44" fill="none" aria-hidden="true" className="size-10">
                      <path
                        d="M6 4a4 4 0 0 1 4-4h16l10 10v30a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V4Z"
                        className="fill-accent"
                      />
                      <path d="M26 0v7a3 3 0 0 0 3 3h7L26 0Z" className="fill-white/35" />
                    </svg>
                    <span className="absolute bottom-1.5 font-mono text-[8px] font-bold text-white">PDF</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">weekend-route-notes.pdf</p>
                    <p className="mt-0.5 text-[11px] tabular-nums text-subtle">2.4 MB</p>
                  </div>
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-raised text-muted">
                    <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
              <div className="flex gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => setLiked((prev) => !prev)}
                  aria-pressed={liked}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-full pl-2 pr-2 text-xs font-semibold shadow-sm transition-colors duration-150",
                    liked ? "bg-accent text-accent-ink" : "border border-line bg-surface/95 text-ink hover:bg-surface",
                  )}
                >
                  <span aria-hidden="true">👍</span>
                  <span className="flex -space-x-0.5">
                    <span className={cn("flex rounded-full ring-[1.5px]", liked ? "ring-accent" : "ring-surface")}>
                      <Avatar name="Arman" className="size-[18px] text-[7.5px]" />
                    </span>
                    <span className={cn("flex rounded-full ring-[1.5px]", liked ? "ring-accent" : "ring-surface")}>
                      <Avatar name="Mina" className="size-[18px] text-[7.5px]" />
                    </span>
                  </span>
                </button>
                <span className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface/95 px-2.5 text-xs font-semibold tabular-nums text-ink shadow-sm">
                  <span aria-hidden="true">📍</span>
                  <span>1</span>
                </span>
              </div>
            </div>
          </div>

          {/* Outgoing violet message with Telegram tail + double tick */}
          <div className="flex justify-end pr-1">
            <div className="tg-bubble-shadow relative max-w-[82%] rounded-[16px] rounded-br-[4px] bg-bubble-mine px-3 py-1.5 text-sm text-bubble-mine-ink">
              <PreviewTail mine />
              <p className="flow-root leading-snug">
                Got it — grabbing the file now.
                <span
                  dir="ltr"
                  className="float-end ms-2.5 mt-1 inline-flex items-center gap-1 text-[11px] tabular-nums text-white/80"
                >
                  14:19
                  <CheckCheck className="size-3.5" aria-hidden="true" />
                </span>
              </p>
            </div>
          </div>

          {/* Outgoing violet interactive voice note (white play circle like Telegram Web K) */}
          <div className="flex justify-end pr-1">
            <div className="tg-bubble-shadow relative w-[min(17.5rem,84%)] rounded-[16px] rounded-br-[4px] bg-bubble-mine px-2.5 py-2">
              <PreviewTail mine />
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPlaying((prev) => !prev)}
                  aria-label={playing ? "Pause sample voice note" : "Play sample voice note"}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-accent transition-colors duration-150 hover:bg-white/90"
                >
                  {playing ? (
                    <Pause className="size-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="ml-0.5 size-4 fill-current" aria-hidden="true" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex h-6 flex-1 items-center gap-[2px] overflow-hidden" aria-hidden="true">
                    {PREVIEW_BARS.map((height, index) => (
                      <span
                        key={index}
                        className={cn(
                          "min-w-0 flex-1 rounded-full transition-colors duration-150",
                          index <= progress ? "bg-white" : "bg-white/40",
                        )}
                        style={{ height: `${height}%` }}
                      />
                    ))}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums text-white/80">
                    <span className="inline-flex items-center gap-1.5">
                      0:18
                      <span className="size-1.5 rounded-full bg-white" aria-hidden="true" />
                    </span>
                    <span dir="ltr" className="inline-flex items-center gap-0.5">
                      14:20
                      <CheckCheck className="size-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Single Floating Pill Composer with nested violet Mic button */}
        <div className="px-3 pb-3 pt-1">
          <div className="tg-glass flex h-11 items-center gap-2 rounded-full pl-3.5 pr-1.5 text-xs text-subtle">
            <Paperclip className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 truncate text-sm">Message</span>
            <Smile className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink">
              <Mic className="size-4" aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Capability({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-ink">
        <span className="text-accent-text [&_svg]:size-4" aria-hidden="true">
          {icon}
        </span>
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{children}</p>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="tg-bar sticky top-0 z-20 border-b border-line pt-safe">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-[15px] font-semibold tracking-tight" translate="no">
              Gosip
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            <Link href="/streams" className={buttonClass({ variant: "ghost", size: "sm" })}>
              <MonitorPlay className="size-3.5 text-muted" aria-hidden="true" />
              <span>Streams</span>
            </Link>
            <InstallButton />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 sm:px-6">
        <section className="grid items-center gap-10 py-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 lg:py-16">
          <div className="min-w-0">
            <h1 className="text-balance text-[clamp(2rem,4.5vw,3.125rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-ink">
              Fast rooms for chat, voice, and files.
            </h1>
            <p className="mt-3.5 max-w-md text-pretty text-[15px] leading-relaxed text-muted">
              No sign-up or phone number. Pick a display name, open the lounge, or start a private room with a shareable
              code — files up to 500&nbsp;MB stream live.
            </p>
            <div className="mt-7">
              <RoomLauncher />
            </div>
          </div>

          <div className="min-w-0">
            <RoomPreview />
          </div>
        </section>

        <section aria-label="Capabilities" className="grid gap-6 border-t border-line py-10 sm:grid-cols-2 lg:grid-cols-4">
          <Capability icon={<Lock />} title="Private rooms">
            Create a room with a 12-character code, switch rooms from the sidebar, and invite by link or QR.
          </Capability>
          <Capability icon={<Mic />} title="Voice notes">
            Record in the browser with live waveforms, inline speed toggles, and media-key controls.
          </Capability>
          <Capability icon={<SmilePlus />} title="Emoji reactions">
            React directly on messages with mini-avatar chips, or insert any emoji from the composer.
          </Capability>
          <Capability icon={<Paperclip />} title="500 MB file drops">
            Drag, paste, or pick photos, videos, audio, and archives with live background uploads.
          </Capability>
        </section>

        <section aria-labelledby="updates-heading" className="border-t border-line py-10">
          <h2 id="updates-heading" className="text-sm font-semibold text-ink">
            Recent updates
          </h2>
          <ol className="mt-4 divide-y divide-line border-t border-line">
            {RELEASES.map((release) => (
              <li key={release.version} className="grid gap-2 py-4 sm:grid-cols-[5rem_minmax(0,1fr)] sm:gap-6">
                <span className="font-mono text-xs font-medium tabular-nums text-subtle" translate="no">
                  v{release.version}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{release.title}</p>
                  {release.notes.length > 0 && (
                    <ul className="mt-2 grid gap-1 text-sm text-muted sm:grid-cols-2 sm:gap-x-6">
                      {release.notes.map((note) => (
                        <li key={note} className="flex gap-2">
                          <span className="mt-2 size-1 shrink-0 rounded-full bg-subtle" aria-hidden="true" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 pb-safe text-xs text-subtle sm:px-6">
          <span translate="no">© {new Date().getFullYear()} Gosip</span>
          <Link href="/streams" className="transition-colors hover:text-ink">
            Screen streaming (in progress)
          </Link>
        </div>
      </footer>
    </div>
  );
}
