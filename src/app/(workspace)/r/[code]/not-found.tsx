import { ArrowLeft, DoorClosed } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export default function RoomNotFound() {
  return (
    <main className="tg-wallpaper flex min-h-dvh items-center justify-center px-6">
      <div className="tg-glass relative z-[1] w-full max-w-sm rounded-[24px] p-8 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-raised text-muted">
          <DoorClosed className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-ink">Room not found</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The code may be mistyped or the link is incomplete. Ask whoever invited you to share it again.
        </p>
        <Link href="/" className={buttonClass({ variant: "primary", size: "md", className: "mt-6" })}>
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to Gosip
        </Link>
      </div>
    </main>
  );
}
