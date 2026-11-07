import { DoorClosed } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export default function RoomNotFound() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-6">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/3 h-96 w-96 -translate-x-1/2 rounded-full bg-accent/10 blur-[120px]" />
      <div className="relative max-w-sm text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-white/[0.04] ring-1 ring-inset ring-line-strong">
          <DoorClosed className="size-7 text-muted" />
        </span>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">This room doesn&apos;t exist</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The code might be mistyped, or the link is incomplete. Ask whoever invited you to share it again.
        </p>
        <Link href="/" className={buttonClass({ variant: "primary", size: "lg", className: "mt-8" })}>
          Back to Gosip
        </Link>
      </div>
    </main>
  );
}
