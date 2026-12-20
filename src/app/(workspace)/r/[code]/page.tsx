import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import ChatRoom from "@/features/chat/components/ChatRoom";
import { RoomPasswordGate } from "@/features/rooms/RoomPasswordGate";
import { isRoomId, normalizeRoomCode, roomHref, type RoomInfo, type RoomJoinPreview } from "@/shared/chat";
import { getSession } from "@/server/auth";
import { HttpError } from "@/server/http";
import { requireRoomAccess } from "@/server/rooms";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Room",
  robots: { index: false, follow: false },
};

export default async function RoomPage({ params }: Props) {
  const { code: rawParam } = await params;
  const decoded = decodeURIComponent(rawParam);
  const normalizedCode = normalizeRoomCode(decoded);
  const lookup = normalizedCode ?? decoded;

  const ctx = await getSession();
  if (!ctx) {
    redirect(`/auth?next=${encodeURIComponent(`/r/${lookup}`)}`);
  }

  if (!isRoomId(lookup) && !normalizedCode) {
    notFound();
  }

  let roomInfo: RoomInfo | null = null;
  let canonicalId: string | null = null;
  let redirectDraftPeerId: string | null = null;
  let passwordPreview: RoomJoinPreview | null = null;
  let accessError: { status: number; message: string } | null = null;

  try {
    const access = await requireRoomAccess(lookup, ctx.user.id, { allowInviteJoin: true });
    if (access.room.kind === "dm" && access.member.hidden && access.info.peer) {
      redirectDraftPeerId = access.info.peer.id;
    } else {
      roomInfo = access.info;
      canonicalId = access.room.id;
    }
  } catch (error) {
    if (error instanceof HttpError) {
      if (error.code === "PASSWORD_REQUIRED" && error.data?.preview) {
        passwordPreview = error.data.preview as RoomJoinPreview;
      } else {
        accessError = { status: error.status, message: error.message };
      }
    } else {
      accessError = { status: 403, message: "You don't have access to this room." };
    }
  }

  if (redirectDraftPeerId) {
    redirect(`/dm/${redirectDraftPeerId}`);
  }

  if (passwordPreview) {
    return <RoomPasswordGate preview={passwordPreview} inviteCode={lookup} />;
  }

  if (accessError) {
    if (accessError.status === 404) notFound();
    return (
      <main className="tg-wallpaper flex min-h-dvh items-center justify-center px-4 py-10">
        <div className="tg-glass relative z-[1] w-full max-w-sm rounded-[24px] p-6 text-center">
          <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-danger-subtle text-danger">
            <ShieldAlert className="size-6" aria-hidden="true" />
          </span>
          <h1 className="text-lg font-semibold text-ink">Access unavailable</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{accessError.message}</p>
          <div className="mt-5 flex justify-center">
            <Link href="/chat" className={buttonClass({ variant: "primary" })}>
              Back to Gosip
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (canonicalId && canonicalId !== decoded) {
    redirect(roomHref(canonicalId));
  }

  if (!roomInfo) notFound();
  return <ChatRoom room={roomInfo} />;
}
