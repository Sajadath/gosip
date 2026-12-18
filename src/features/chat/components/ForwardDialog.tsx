"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, Forward, Hash, Search, Send, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/features/auth/store";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { LIMITS, type Room, type RoomInfo, type UserPublic } from "@/shared/chat";
import { ApiError, chatApi, roomsApi, usersApi } from "../api";
import { ROOMS_QUERY_KEY } from "../cache";
import { useRoomUi } from "../stores/room";
import { KIND_LABEL, KindIcon } from "./attachments/kind";

type SelectedTarget =
  | { kind: "room"; id: string; label: string; avatarUrl: string | null; roomKind: RoomInfo["kind"] }
  | { kind: "user"; id: string; label: string; avatarUrl: string | null };

export function ForwardDialog({ room }: { room: Room }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const coarsePointer = useCoarsePointer();
  const messages = useRoomUi((state) => state.forwardMessages);
  const openForward = useRoomUi((state) => state.openForward);
  const clearSelection = useRoomUi((state) => state.clearSelection);

  const [query, setQuery] = useState("");
  const [comment, setComment] = useState("");
  const [selected, setSelected] = useState<SelectedTarget[]>([]);
  const [pending, setPending] = useState(false);

  const open = messages.length > 0;
  const single = messages.length === 1 ? messages[0] : null;
  const normalized = query.trim().toLowerCase();

  const roomsQuery = useQuery({
    queryKey: ROOMS_QUERY_KEY,
    queryFn: () => roomsApi.list(),
    enabled: open && !!user,
    staleTime: 15_000,
  });

  const peopleQuery = useQuery({
    queryKey: ["users", "forward-search", normalized],
    queryFn: () => usersApi.search(normalized),
    enabled: open && !!user,
    staleTime: 10_000,
  });

  const reset = () => {
    setQuery("");
    setComment("");
    setSelected([]);
  };

  const close = () => {
    if (pending) return;
    reset();
    openForward(null);
  };

  const allRooms = roomsQuery.data?.rooms ?? [];
  const filteredRooms = normalized
    ? allRooms.filter(
        (r) =>
          r.title.toLowerCase().includes(normalized) ||
          (r.peer?.username.toLowerCase().includes(normalized.replace(/^@/, "")) ?? false),
      )
    : allRooms;

  // Exclude self and people who already have an active DM shown above in filteredRooms
  const dmPeerIds = new Set(allRooms.filter((r) => r.kind === "dm" && r.peer?.id).map((r) => r.peer!.id));
  const extraPeople = (peopleQuery.data?.users ?? []).filter(
    (u) => u.id !== user?.id && !dmPeerIds.has(u.id),
  );

  const isPicked = (kind: "room" | "user", id: string) =>
    selected.some((item) => item.kind === kind && item.id === id);

  const toggleRoom = (target: RoomInfo) => {
    setSelected((prev) =>
      prev.some((item) => item.kind === "room" && item.id === target.id)
        ? prev.filter((item) => !(item.kind === "room" && item.id === target.id))
        : [
            ...prev,
            {
              kind: "room",
              id: target.id,
              label: target.title,
              avatarUrl: target.avatarUrl ?? null,
              roomKind: target.kind,
            },
          ],
    );
  };

  const toggleUser = (target: UserPublic) => {
    setSelected((prev) =>
      prev.some((item) => item.kind === "user" && item.id === target.id)
        ? prev.filter((item) => !(item.kind === "user" && item.id === target.id))
        : [
            ...prev,
            {
              kind: "user",
              id: target.id,
              label: target.displayName,
              avatarUrl: target.avatarUrl,
            },
          ],
    );
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (messages.length === 0 || selected.length === 0 || pending) return;
    setPending(true);
    try {
      const targetRoomIds = selected.filter((t) => t.kind === "room").map((t) => t.id);
      const targetUserIds = selected.filter((t) => t.kind === "user").map((t) => t.id);
      if (single) {
        const res = await chatApi.forward(room, single.id, {
          targetRoomIds,
          targetUserIds,
          comment: comment.trim() || undefined,
        });
        sileo.success({
          title:
            res.forwardedCount === 1
              ? `Forwarded to ${selected[0].label}`
              : `Forwarded to ${res.forwardedCount} chats`,
        });
      } else {
        const res = await chatApi.forwardBatch(room, {
          messageIds: messages.map((m) => m.id),
          targetRoomIds,
          targetUserIds,
          comment: comment.trim() || undefined,
        });
        sileo.success({
          title:
            res.forwardedRooms === 1
              ? `Forwarded ${messages.length} messages to ${selected[0].label}`
              : `Forwarded ${messages.length} messages to ${res.forwardedRooms} chats`,
        });
      }
      void queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
      reset();
      openForward(null);
      clearSelection();
    } catch (err) {
      sileo.error({
        title: "Couldn't forward",
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setPending(false);
    }
  };

  const previewText = single
    ? single.text ||
      (single.attachment
        ? `${KIND_LABEL[single.attachment.kind]} · ${single.attachment.fileName}`
        : "Message")
    : `${messages.length} messages selected`;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && close()}
      title={
        <span className="flex items-center gap-2">
          <Forward className="size-4 text-accent-text" aria-hidden="true" />
          {single ? "Forward message" : `Forward ${messages.length} messages`}
        </span>
      }
      description="Choose one or more chats, groups, or people."
      className="max-w-[440px]"
    >
      {open && (
        <form onSubmit={submit} className="space-y-3">
          {/* Source message snippet */}
          <div className="flex items-center gap-2.5 rounded-[16px] bg-input-pill px-3 py-2">
            <span className="w-[2.5px] self-stretch rounded-full bg-accent" aria-hidden="true" />
            {single?.attachment && (
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-accent-text">
                <KindIcon kind={single.attachment.kind} className="size-4" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold text-accent-text">
                {single
                  ? (single.forwardedFrom?.name ?? single.sender.name)
                  : [...new Set(messages.map((m) => m.sender.name))].slice(0, 3).join(", ")}
              </p>
              <p className="truncate text-xs text-muted" dir="auto">
                <EmojiText text={previewText} emojiSize={14} />
              </p>
            </div>
          </div>

          {/* Search input */}
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 size-4 text-subtle" aria-hidden="true" />
            <input
              type="search"
              autoFocus={!coarsePointer}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats, groups, or @username…"
              className="h-10 w-full rounded-full bg-input-pill pl-10 pr-4 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
            />
          </div>

          {/* Selected target pills */}
          {selected.length > 0 && (
            <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
              {selected.map((target) => (
                <button
                  key={`${target.kind}:${target.id}`}
                  type="button"
                  onClick={() =>
                    setSelected((prev) => prev.filter((item) => !(item.kind === target.kind && item.id === target.id)))
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent-subtle py-0.5 pl-1 pr-2 text-xs font-medium text-accent-text hover:bg-accent/25"
                >
                  <Avatar name={target.label} src={target.avatarUrl} className="size-5 text-[9px]" />
                  <span className="max-w-28 truncate">{target.label}</span>
                  <X className="size-3" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {/* Destination list */}
          <div className="max-h-60 overflow-y-auto overscroll-contain rounded-[18px] bg-input-pill p-1.5">
            {roomsQuery.isPending ? (
              <div className="flex justify-center py-8">
                <Spinner className="size-4 text-muted" />
              </div>
            ) : (
              <div className="space-y-2">
                {filteredRooms.length > 0 && (
                  <ul className="space-y-0.5">
                    {filteredRooms.map((r) => {
                      const picked = isPicked("room", r.id);
                      return (
                        <li key={r.id}>
                          <button
                            type="button"
                            onClick={() => toggleRoom(r)}
                            className={cn(
                              "flex w-full items-center gap-2.5 rounded-[13px] px-2.5 py-2 text-left transition-colors",
                              picked ? "bg-accent-subtle" : "hover:bg-raised/85",
                            )}
                          >
                            {r.kind === "saved" ? (
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white">
                                <Bookmark className="size-4 fill-current" aria-hidden="true" />
                              </span>
                            ) : r.kind === "lounge" ? (
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white">
                                <Hash className="size-4" aria-hidden="true" />
                              </span>
                            ) : (
                              <Avatar name={r.title} src={r.avatarUrl} className="size-9 text-xs" />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-ink" dir="auto">
                                {r.title}
                              </span>
                              <span className="block truncate text-[11px] text-subtle">
                                {r.kind === "saved"
                                  ? "Saved Messages"
                                  : r.kind === "dm" && r.peer
                                    ? `@${r.peer.username}`
                                    : r.kind === "lounge"
                                      ? "Public lounge"
                                      : `Private group · ${r.memberCount ?? 1} members`}
                              </span>
                            </span>
                            <span
                              className={cn(
                                "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                                picked ? "border-accent bg-accent text-accent-ink" : "border-line-strong",
                              )}
                            >
                              {picked && <Check className="size-3" aria-hidden="true" />}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {extraPeople.length > 0 && (
                  <div className={cn(filteredRooms.length > 0 && "border-t border-line pt-2")}>
                    <p className="px-2.5 pb-1 text-[11px] font-semibold text-subtle">People on Gosip</p>
                    <ul className="space-y-0.5">
                      {extraPeople.map((person) => {
                        const picked = isPicked("user", person.id);
                        return (
                          <li key={person.id}>
                            <button
                              type="button"
                              onClick={() => toggleUser(person)}
                              className={cn(
                                "flex w-full items-center gap-2.5 rounded-[13px] px-2.5 py-2 text-left transition-colors",
                                picked ? "bg-accent-subtle" : "hover:bg-raised/85",
                              )}
                            >
                              <Avatar name={person.displayName} src={person.avatarUrl} className="size-9 text-xs" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-ink" dir="auto">
                                  {person.displayName}
                                </span>
                                <span className="block truncate text-[11px] text-accent-text">@{person.username}</span>
                              </span>
                              <span
                                className={cn(
                                  "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                                  picked ? "border-accent bg-accent text-accent-ink" : "border-line-strong",
                                )}
                              >
                                {picked && <Check className="size-3" aria-hidden="true" />}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {filteredRooms.length === 0 && extraPeople.length === 0 && (
                  <p className="py-8 text-center text-xs text-subtle">No matching chats or people found.</p>
                )}
              </div>
            )}
          </div>

          {/* Optional comment */}
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={LIMITS.maxTextLength}
            dir="auto"
            placeholder="Add a comment (optional)…"
            className="h-9 w-full rounded-full bg-input-pill px-4 text-xs text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
          />

          <div className="flex justify-end gap-2 pt-0.5">
            <Button type="button" variant="ghost" disabled={pending} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={pending || selected.length === 0}>
              {pending ? (
                <Spinner className="size-4" />
              ) : (
                <>
                  <Send className="size-3.5" aria-hidden="true" />
                  {selected.length > 1 ? `Forward to ${selected.length}` : "Forward"}
                </>
              )}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
