import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Dialog } from "@/components/ui/Dialog";
import type { Message, RoomInfo } from "@/shared/chat";
import { useRoomUi } from "../stores/room";
import { X } from "lucide-react";
import { roomHref } from "@/shared/chat";

async function request(params: Record<string, string>, signal: AbortSignal) {
  const res = await fetch("/api/history?" + new URLSearchParams(params), { signal });
  if (!res.ok) throw Error("History unavailable");
  return res.json();
}
type Page = { items: (Message & { roomId: string; title: string })[]; next: string | null };
export function useHistory(params: Record<string, string>, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: ["history", params],
    enabled,
    initialPageParam: "",
    queryFn: ({ pageParam, signal }): Promise<Page> =>
      request(pageParam ? { ...params, cursor: pageParam } : params, signal),
    getNextPageParam: (p) => p.next,
  });
  return {
    items: query.data?.pages.flatMap((p) => p.items) ?? [],
    footer: query.isError ? (
      <button onClick={() => void query.refetch()}>Retry loading history</button>
    ) : query.isFetching ? (
      <p className="p-3 text-center text-sm">Loading...</p>
    ) : query.hasNextPage ? (
      <button className="w-full p-3 text-accent-text" onClick={() => void query.fetchNextPage()}>
        Load older results
      </button>
    ) : null,
  };
}

export function History({ room, close, jump }: { room: RoomInfo; close: () => void; jump: (id: string) => void }) {
  const [text, set] = useState("");
  const [q, debounce] = useState("");
  const [all, toggle] = useState(false);
  const [from, sender] = useState("");
  const [date, day] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => debounce(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const ready = !!(q || from || (date && !all));
  const params: Record<string, string> = { q, from };
  if (!all) params.room = room.id;
  if (date) params.since = new Date(date + "T00:00:00").toISOString();
  const history = useHistory(params, ready);
  return (
    <Dialog open title="Search messages" onOpenChange={close} className="max-w-lg">
      <div className="mt-4 grid gap-2 text-sm">
        <input
          autoFocus
          type="search"
          placeholder="Messages or file names"
          className="rounded-lg bg-raised p-3"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <div className="flex gap-2">
          <input
            placeholder="Sender"
            className="min-w-0 flex-1 rounded-lg bg-raised p-2"
            value={from}
            onChange={(e) => sender(e.target.value)}
          />
          <input
            aria-label="Since date"
            type="date"
            className="min-w-0 flex-1 rounded-lg bg-raised p-2"
            value={date}
            onChange={(e) => day(e.target.value)}
          />
        </div>
        <label>
          <input type="checkbox" checked={all} onChange={(e) => toggle(e.target.checked)} /> All conversations
        </label>
        <div className="max-h-[48dvh] overflow-y-auto">
          {ready &&
            history.items.map((m) => (
              <button
                key={m.id}
                className="block w-full border-b border-line py-3 text-left hover:bg-raised"
                onClick={() => {
                  if (m.roomId === room.id) {
                    close();
                    jump(m.id);
                  } else location.assign(roomHref(m.roomId) + "#message=" + encodeURIComponent(m.id));
                }}
              >
                <div className="text-xs text-muted">
                  {all && m.title + " / "}
                  {m.sender.name} · {new Date(m.createdAt).toLocaleString()}
                </div>
                <div className="line-clamp-3 break-words" dir="auto">
                  {m.text} {m.attachment?.fileName}
                </div>
              </button>
            ))}
          {ready && (history.footer || (!history.items.length && <p>No matches</p>))}
        </div>
      </div>
    </Dialog>
  );
}
export function CatchUp({ room, open, close }: { room: RoomInfo; open: boolean; close: () => void }) {
  const since = useRoomUi((s) => s.initialLastReadAt);
  const [hidden, hide] = useState(false);
  const [initialUnread] = useState(room.unreadCount ?? 0);
  const auto = !hidden && !!since && (room.kind === "group" || room.kind === "lounge") && initialUnread >= 10;
  const { data, isError } = useQuery({
    queryKey: ["catch", room.id, since],
    enabled: !!since && (open || auto),
    queryFn: ({ signal }): Promise<Record<string, number>> =>
      request({ kind: "catch", room: room.id, since: since! }, signal),
    staleTime: Infinity,
  });
  const content = !since
    ? "No unread messages"
    : isError
      ? "Summary unavailable"
      : data
        ? Object.entries(data)
            .filter(([k, v]) => v || k === "messages")
            .map(([k, v]) => v + " " + k)
            .join(" · ")
        : "Loading...";
  if (open)
    return (
      <Dialog open title="Catch me up" onOpenChange={close}>
        <p className="mt-3 text-sm">{content}</p>
      </Dialog>
    );
  return auto && data ? (
    <div className="flex items-center justify-between gap-2 bg-accent-subtle px-4 py-2 text-xs text-accent-text">
      {content}
      <button aria-label="Dismiss summary" onClick={() => hide(true)}>
        <X size={16} />
      </button>
    </div>
  ) : null;
}
