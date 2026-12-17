"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, LogOut, Trash2, UserMinus, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import type { Room } from "@/shared/chat";
import { ApiError, roomsApi } from "../api";
import { messagesKey, removeRoomFromCache } from "../cache";
import { useRoomUi } from "../stores/room";

/** Tracks rooms the current client intentionally deleted/left so SSE doesn't show a duplicate toast. */
export const selfDeletedRooms = new Set<string>();

function ChoiceCard({
  selected,
  onSelect,
  title,
  description,
  danger,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex w-full items-start gap-3 rounded-[16px] p-3 text-left transition-colors ring-1 ring-inset",
        selected
          ? danger
            ? "bg-danger-subtle/70 ring-danger/55"
            : "bg-accent-subtle/80 ring-accent/55"
          : "bg-input-pill ring-line hover:bg-raised/70",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full border transition-colors",
          selected
            ? danger
              ? "border-danger bg-danger text-white"
              : "border-accent bg-accent text-accent-ink"
            : "border-line-strong bg-surface",
        )}
      >
        {selected && <Check className="size-3 stroke-[2.8]" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm font-semibold", selected && danger ? "text-danger" : "text-ink")}>
          {title}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>
      </span>
    </button>
  );
}

/**
 * Unified Telegram-style prompt for:
 * - Deleting a DM ("Delete just for me" vs "Also delete for [Peer]")
 * - Leaving a group (with owner choice: "Just leave" vs "Leave and delete for everyone")
 * - Deleting a group permanently (owner)
 * - Clearing Saved Messages
 */
export function DeleteLeaveDialog({ activeRoomId }: { activeRoomId: Room }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const action = useRoomUi((state) => state.roomAction);
  const askRoomAction = useRoomUi((state) => state.askRoomAction);

  const [dmScope, setDmScope] = useState<"me" | "both">("me");
  const [ownerDeleteAll, setOwnerDeleteAll] = useState(false);
  const [pending, setPending] = useState(false);

  const [prevKey, setPrevKey] = useState<string | null>(null);
  const currentKey = action ? `${action.room.id}:${action.mode}` : null;
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    setDmScope("me");
    setOwnerDeleteAll(false);
  }

  const room = action?.room ?? null;
  const mode = action?.mode ?? "delete";

  const isDm = room?.kind === "dm";
  const isGroup = room?.kind === "group";
  const isSaved = room?.kind === "saved";
  const isOwner = isGroup && room?.myRole === "owner";
  const hasOtherMembers = (room?.memberCount ?? 2) > 1;

  const close = () => {
    if (pending) return;
    askRoomAction(null);
  };

  const confirm = async () => {
    if (!room || pending) return;
    setPending(true);
    selfDeletedRooms.add(room.id);

    try {
      if (isSaved) {
        await roomsApi.remove(room.id, "me");
        void queryClient.invalidateQueries({ queryKey: messagesKey(room.id) });
        void queryClient.invalidateQueries({ queryKey: ["rooms"] });
        sileo.success({ title: "Saved Messages cleared and storage freed" });
        askRoomAction(null);
        return;
      }

      if (isDm) {
        await roomsApi.remove(room.id, dmScope);
        removeRoomFromCache(queryClient, room.id);
        queryClient.removeQueries({ queryKey: messagesKey(room.id) });
        sileo.success({
          title:
            dmScope === "both"
              ? `Deleted chat with ${room.title} for both of you`
              : `Deleted chat with ${room.title} for you`,
        });
        askRoomAction(null);
        if (activeRoomId === room.id) {
          useRoomUi.getState().setInfoOpen(false);
          router.replace("/chat");
        }
        return;
      }

      if (isGroup) {
        if (mode === "leave") {
          const deleteForEveryone = isOwner && hasOtherMembers && ownerDeleteAll;
          const res = await roomsApi.leave(room.id, { deleteForEveryone });
          removeRoomFromCache(queryClient, room.id);
          queryClient.removeQueries({ queryKey: messagesKey(room.id) });
          sileo.success({
            title: deleteForEveryone
              ? `Deleted "${room.title}" for everyone`
              : res.deletedRoom
                ? `Left & deleted "${room.title}"`
                : `Left "${room.title}"`,
          });
        } else {
          await roomsApi.remove(room.id, "both");
          removeRoomFromCache(queryClient, room.id);
          queryClient.removeQueries({ queryKey: messagesKey(room.id) });
          sileo.success({ title: `Deleted "${room.title}" for everyone` });
        }

        askRoomAction(null);
        if (activeRoomId === room.id) {
          useRoomUi.getState().setInfoOpen(false);
          router.replace("/chat");
        }
      }
    } catch (err) {
      selfDeletedRooms.delete(room.id);
      sileo.error({
        title: "Action failed",
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setPending(false);
      window.setTimeout(() => selfDeletedRooms.delete(room.id), 4_000);
    }
  };

  const title = !room
    ? ""
    : isSaved
      ? "Clear Saved Messages?"
      : isDm
        ? `Delete chat with ${room.title}?`
        : mode === "leave"
          ? `Leave "${room.title}"?`
          : `Delete "${room.title}"?`;

  const confirmLabel = !room
    ? "Confirm"
    : isSaved
      ? "Clear all"
      : isDm
        ? dmScope === "both"
          ? "Delete for both"
          : "Delete for me"
        : mode === "leave"
          ? isOwner && hasOtherMembers && ownerDeleteAll
            ? "Delete for everyone"
            : "Leave group"
          : "Delete for everyone";

  return (
    <Dialog
      open={!!room}
      onOpenChange={(open) => !open && close()}
      title={
        <span className="flex items-center gap-2">
          {mode === "leave" && isGroup ? (
            <LogOut className="size-4 text-danger" aria-hidden="true" />
          ) : (
            <Trash2 className="size-4 text-danger" aria-hidden="true" />
          )}
          <span className="truncate">{title}</span>
        </span>
      }
      className="max-w-[420px]"
    >
      {room && (
        <div className="space-y-4">
          {/* Room preview header */}
          <div className="flex items-center gap-3 rounded-[16px] bg-input-pill p-2.5">
            {isSaved ? (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white">
                <Bookmark className="size-4.5 fill-current" aria-hidden="true" />
              </span>
            ) : (
              <Avatar name={room.title} src={room.avatarUrl} className="size-10 text-xs" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink" dir="auto">
                {room.title}
              </p>
              <p className="truncate text-xs text-subtle">
                {isDm && room.peer
                  ? `@${room.peer.username}`
                  : isGroup
                    ? `${room.memberCount ?? 1} ${(room.memberCount ?? 1) === 1 ? "member" : "members"}`
                    : "Personal cloud storage"}
              </p>
            </div>
          </div>

          {/* DM scope selector: Delete for me vs Delete for both */}
          {isDm && (
            <div role="radiogroup" aria-label="Delete chat scope" className="space-y-2">
              <ChoiceCard
                selected={dmScope === "me"}
                onSelect={() => setDmScope("me")}
                title="Delete just for me"
                description={`Removes this chat and clears its history from your account. ${room.title} keeps their copy.`}
              />
              <ChoiceCard
                selected={dmScope === "both"}
                onSelect={() => setDmScope("both")}
                title={`Also delete for ${room.title}`}
                description="Permanently deletes all messages, photos, and files for both of you. This cannot be undone."
                danger
              />
            </div>
          )}

          {/* Group leave prompt (with owner option to keep alive vs delete for everyone) */}
          {isGroup && mode === "leave" && (
            isOwner && hasOtherMembers ? (
              <div role="radiogroup" aria-label="Leave group options" className="space-y-2">
                <ChoiceCard
                  selected={!ownerDeleteAll}
                  onSelect={() => setOwnerDeleteAll(false)}
                  title="Leave group"
                  description="You leave the private room and ownership automatically transfers to another admin or member."
                />
                <ChoiceCard
                  selected={ownerDeleteAll}
                  onSelect={() => setOwnerDeleteAll(true)}
                  title="Leave and delete for everyone"
                  description={`Permanently deletes "${room.title}", all messages, and all uploaded files for every member.`}
                  danger
                />
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-[16px] bg-input-pill p-3 text-xs leading-relaxed text-muted">
                {hasOtherMembers ? (
                  <UserMinus className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden="true" />
                ) : (
                  <Users className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                )}
                <p>
                  {!hasOtherMembers
                    ? "You're the last member in this room. Leaving will permanently delete the room and all its uploaded files."
                    : room.hasPassword
                      ? "You'll be removed from this private room. To rejoin later, you'll need the invite code and room password (or an admin to re-add you)."
                      : "You'll be removed from this group and won't receive new messages from it."}
                </p>
              </div>
            )
          )}

          {/* Group permanent delete prompt */}
          {isGroup && mode === "delete" && (
            <p className="text-xs leading-relaxed text-muted">
              All messages, media, and uploaded files in <strong className="font-semibold text-ink">{room.title}</strong>{" "}
              will be permanently deleted for every member and wiped from disk. This cannot be undone.
            </p>
          )}

          {/* Saved Messages clear prompt */}
          {isSaved && (
            <p className="text-xs leading-relaxed text-muted">
              All notes, messages, and uploaded files in Saved Messages will be permanently deleted from the database and
              disk to free storage.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" disabled={pending} onClick={close}>
              Cancel
            </Button>
            <Button type="button" variant="danger" disabled={pending} onClick={() => void confirm()}>
              {pending ? <Spinner className="size-4" /> : confirmLabel}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
