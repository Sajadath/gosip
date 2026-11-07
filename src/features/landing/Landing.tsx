"use client";

import { ArrowRight, Download, Lock, Mic, MonitorPlay, Paperclip, SmilePlus, Sparkles } from "lucide-react";
import { motion, type Variants } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClass } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { NameDialog } from "@/features/identity/NameDialog";
import { NameForm } from "@/features/identity/NameForm";
import { useIdentity, useIdentityReady } from "@/features/identity/store";
import { useInstallPrompt } from "@/features/pwa/store";
import { PrivateRooms } from "@/features/rooms/PrivateRooms";
import { cn } from "@/lib/cn";
import { RELEASES } from "./releases";

const rise: Variants = {
  hidden: { opacity: 0, y: 18, filter: "blur(6px)" },
  show: (index: number = 0) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { delay: 0.08 * index, duration: 0.7, ease: [0.16, 1, 0.3, 1] },
  }),
};

function Aurora() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute left-1/2 top-[-18rem] h-[38rem] w-[38rem] -translate-x-1/2 animate-aurora rounded-full bg-accent/25 blur-[140px]" />
      <div className="absolute right-[-10rem] top-[10rem] h-[28rem] w-[28rem] animate-aurora rounded-full bg-sky-500/15 blur-[140px] [animation-delay:-6s]" />
      <div className="absolute bottom-[-12rem] left-[-8rem] h-[30rem] w-[30rem] animate-aurora rounded-full bg-violet-500/15 blur-[150px] [animation-delay:-12s]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.035)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
    </div>
  );
}

function InstallButton({ className }: { className?: string }) {
  const canInstall = useInstallPrompt((state) => !!state.deferred);
  const install = useInstallPrompt((state) => state.install);
  if (!canInstall) return null;
  return (
    <Button size="sm" onClick={() => void install()} className={className}>
      <Download className="size-3.5" /> Install app
    </Button>
  );
}

function EntryCard() {
  const ready = useIdentityReady();
  const name = useIdentity((state) => state.name);
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);

  if (!ready) return <div className="skeleton h-[72px] w-full rounded-3xl" />;

  if (!name) {
    return (
      <div className="w-full">
        <NameForm submitLabel="Join" autoFocus={false} onDone={() => router.push("/chat")} />
        <p className="-mt-1 text-xs text-subtle">No account, no email. Just a name.</p>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="flex w-full flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white/[0.04] p-2 pr-4 text-left ring-1 ring-inset ring-line">
          <Avatar name={name} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-subtle">Welcome back</p>
            <p className="truncate font-semibold" dir="auto">
              {name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRenaming(true)}
            className="text-xs font-medium text-muted transition hover:text-ink"
          >
            Not you?
          </button>
        </div>
        <Link
          href="/chat"
          className={buttonClass({
            variant: "primary",
            size: "lg",
            className: "group h-14 rounded-2xl",
          })}
        >
          Enter the lounge
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <NameDialog open={renaming} onOpenChange={setRenaming} />
      </div>
      <PrivateRooms />
    </div>
  );
}

function Feature({
  icon,
  title,
  children,
  index,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  index: number;
}) {
  return (
    <motion.div
      variants={rise}
      custom={index}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-60px" }}
      className="group relative overflow-hidden rounded-3xl bg-white/[0.03] p-5 ring-1 ring-inset ring-line transition-colors hover:bg-white/[0.05]"
    >
      <span className="absolute -right-10 -top-10 size-32 rounded-full bg-accent/0 blur-3xl transition-colors duration-500 group-hover:bg-accent/15" />
      <span className="flex size-10 items-center justify-center rounded-2xl bg-accent/10 text-accent ring-1 ring-inset ring-accent/20 [&_svg]:size-5">
        {icon}
      </span>
      <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">{children}</p>
    </motion.div>
  );
}

function ChatPreview() {
  const bubbles = [
    { mine: false, name: "Sara", text: "just dropped the trip photos" },
    { mine: false, name: "Sara", media: true },
    { mine: true, text: "these are unreal" },
    { mine: false, name: "Arman", voice: true },
  ];
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="absolute -inset-6 rounded-[40px] bg-accent/10 blur-3xl" />
      <div className="relative space-y-1.5 rounded-[32px] bg-surface/80 p-4 shadow-[0_40px_100px_-30px_rgb(0_0_0/0.9)] ring-1 ring-line-strong backdrop-blur-xl">
        <div className="mb-3 flex items-center gap-2 border-b border-line pb-3">
          <span className="size-2 rounded-full bg-accent shadow-[0_0_10px_var(--color-accent)]" />
          <span className="text-xs font-medium text-muted">Gosip Lounge · 4 online</span>
        </div>
        {bubbles.map((bubble, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{
              delay: 0.6 + index * 0.35,
              duration: 0.5,
              ease: [0.16, 1, 0.3, 1],
            }}
            className={cn("flex", bubble.mine ? "justify-end" : "justify-start")}
          >
            <div
              className={cn(
                "max-w-[80%] rounded-[18px] px-3 py-2 text-sm",
                bubble.mine
                  ? "rounded-br-md bg-gradient-to-br from-accent/[0.22] to-accent/[0.1] ring-1 ring-inset ring-accent/20"
                  : "rounded-bl-md bg-white/[0.06] ring-1 ring-inset ring-white/[0.06]",
                bubble.media && "p-1",
              )}
            >
              {!bubble.mine && index !== 1 && (
                <p className="mb-0.5 text-xs font-semibold text-sky-300">{bubble.name}</p>
              )}
              {bubble.text}
              {bubble.media && (
                <div className="h-28 w-48 rounded-[14px] bg-[linear-gradient(135deg,#0ea5e9_0%,#22c55e_50%,#f59e0b_100%)] opacity-80" />
              )}
              {bubble.voice && (
                <div className="flex w-48 items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-full bg-accent text-accent-ink">
                    <Mic className="size-4" />
                  </span>
                  <span className="flex h-6 flex-1 items-center gap-[2px]">
                    {[4, 7, 10, 6, 12, 8, 14, 9, 5, 11, 7, 13, 6, 9, 4, 8].map((h, i) => (
                      <span
                        key={i}
                        className={cn("w-[3px] rounded-full", i < 7 ? "bg-accent" : "bg-white/25")}
                        style={{ height: h * 1.6 }}
                      />
                    ))}
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        ))}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2.2 }}
          className="flex items-center gap-1.5 pt-1 text-xs text-accent"
        >
          <span className="flex gap-[3px]">
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                className="size-1 animate-typing rounded-full bg-accent"
                style={{ animationDelay: `${d}ms` }}
              />
            ))}
          </span>
          Mina is typing
        </motion.div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <main className="relative min-h-dvh overflow-hidden">
      <Aurora />

      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col px-5 pt-safe sm:px-8">
        <nav className="flex h-20 items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-lg font-semibold tracking-tight">Gosip</span>
          </Link>
          <InstallButton />
        </nav>

        <section className="grid flex-1 items-center gap-14 py-10 lg:grid-cols-[1.1fr_0.9fr] lg:py-16">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <motion.span
              variants={rise}
              initial="hidden"
              animate="show"
              className="inline-flex items-center gap-2 rounded-full bg-white/[0.04] py-1 pl-1 pr-3 text-xs text-muted ring-1 ring-inset ring-line-strong"
            >
              <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-ink">NEW</span>
              Private rooms, voice messages &amp; reactions
            </motion.span>

            <motion.h1
              variants={rise}
              custom={1}
              initial="hidden"
              animate="show"
              className="mt-6 text-balance bg-gradient-to-b from-white via-white to-white/50 bg-clip-text text-[clamp(2.75rem,8vw,5.25rem)] font-semibold leading-[0.95] tracking-[-0.045em] text-transparent"
            >
              Share anything.
              <br />
              <span className="bg-gradient-to-r from-accent to-emerald-200 bg-clip-text">Instantly.</span>
            </motion.h1>

            <motion.p
              variants={rise}
              custom={2}
              initial="hidden"
              animate="show"
              className="mt-6 max-w-md text-pretty text-[17px] leading-relaxed text-muted"
            >
              Messages, photos, voice notes, videos and files of up to 500 MB, live for everyone in the room. No
              sign-up, just pick a name.
            </motion.p>

            <motion.div variants={rise} custom={3} initial="hidden" animate="show" className="mt-9 w-full max-w-lg">
              <EntryCard />
            </motion.div>

            <motion.div variants={rise} custom={4} initial="hidden" animate="show" className="mt-5">
              <Link
                href="/streams"
                className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-ink"
              >
                <MonitorPlay className="size-4" />
                Screen streaming
                <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-subtle ring-1 ring-inset ring-line">
                  Soon
                </span>
              </Link>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 30, rotate: -1 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ delay: 0.3, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="hidden sm:block"
          >
            <ChatPreview />
          </motion.div>
        </section>

        <section className="grid gap-3 pb-16 sm:grid-cols-2 lg:grid-cols-4">
          <Feature index={0} icon={<Lock />} title="Private rooms">
            Spin up a room with its own unique code. Share the link or QR and see who&apos;s in.
          </Feature>
          <Feature index={1} icon={<Mic />} title="Voice messages">
            Tap the mic, talk, send. Real waveforms, speed control, lock-screen playback.
          </Feature>
          <Feature index={2} icon={<SmilePlus />} title="React with anything">
            Every emoji is one tap away, with your favourites up front.
          </Feature>
          <Feature index={3} icon={<Paperclip />} title="Drop anything">
            Drag, paste or pick files up to 500 MB. Uploads run in the background.
          </Feature>
        </section>

        <section className="pb-20">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted">
            <Sparkles className="size-4 text-accent" /> What&apos;s new
          </h2>
          <ol className="mt-5 space-y-px overflow-hidden rounded-3xl ring-1 ring-inset ring-line">
            {RELEASES.map((release, index) => (
              <li
                key={release.version}
                className={cn("flex gap-4 bg-white/[0.02] p-5", index === 0 && "bg-accent/[0.04]")}
              >
                <span
                  className={cn(
                    "h-fit shrink-0 rounded-full px-2.5 py-1 font-mono text-xs font-semibold ring-1 ring-inset",
                    index === 0 ? "bg-accent text-accent-ink ring-accent" : "text-muted ring-line-strong",
                  )}
                >
                  v{release.version}
                </span>
                <div className="min-w-0">
                  <p className="font-medium">{release.title}</p>
                  {release.notes.length > 0 && (
                    <ul className="mt-2 grid gap-1.5 text-sm text-muted sm:grid-cols-2">
                      {release.notes.map((note) => (
                        <li key={note} className="flex gap-2">
                          <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" />
                          {note}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <footer className="flex items-center justify-between border-t border-line py-6 pb-safe text-xs text-subtle">
          <span>© {new Date().getFullYear()} Gosip</span>
          <span>Made for sharing.</span>
        </footer>
      </div>
    </main>
  );
}
