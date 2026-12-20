import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Settings2,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Users,
  Lock,
  Clock,
  Power,

  Globe,
} from "lucide-react";
import { Dialog, ConfirmDialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { LIMITS } from "@/shared/chat";
import { sileo } from "sileo";
const kinds = { group: "Group", lounge: "Lounge", dm: "Direct chat" };
type Item = {
  id: string;
  kind: keyof typeof kinds;
  title: string;
  description: string;
  owner: { username: string } | null;
  status: string;
  suspendedUntil: string | null;
  allowMemberAdd: boolean;
  _count: { members: number; messages: number };
};
const url = "/api/admin/rooms";
const field = "min-w-0 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink";
export function Rooms() {
  const [kind, type] = useState("all"),
    [status, filter] = useState("all"),
    [page, go] = useState(1),
    [search, input] = useState(""),
    [q, set] = useState(""),
    [room, select] = useState<Item | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      set(search.trim());
      go(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const { data, isError, refetch } = useQuery({
    queryKey: ["admin", "rooms", q, kind, status, page],
    staleTime: 0,
    refetchInterval: 15000,
    queryFn: async ({ signal }): Promise<{ items: Item[]; total: number }> => {
      const res = await fetch(url + "?" + new URLSearchParams({ q, kind, status, page: String(page) }), {
        signal,
      });
      if (!res.ok) throw Error();
      return res.json();
    },
  });
  return (
    <section className="text-sm">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold">
          Rooms <span className="text-muted">{data?.total}</span>
        </h2>
        <label className="flex w-full items-center gap-2 rounded-full bg-surface px-4 py-2.5 sm:w-72">
          <Search size={16} />
          <input
            type="search"
            className="min-w-0 flex-1 bg-transparent outline-none"
            maxLength={120}
            placeholder="Room, ID or username"
            value={search}
            onChange={(e) => input(e.target.value)}
          />
        </label>
        <select
          aria-label="Room type"
          className={field}
          value={kind}
          onChange={(e) => {
            type(e.target.value);
            go(1);
          }}
        >
          <option value="all">All types</option>
          {Object.entries(kinds).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select
          aria-label="Room status"
          className={field}
          value={status}
          onChange={(e) => {
            filter(e.target.value);
            go(1);
          }}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="deactivated">Deactivated</option>
        </select>
      </div>
      <div className="divide-y divide-line border-y border-line">
        {isError ? (
          <Button onClick={() => void refetch()}>Retry</Button>
        ) : !data ? (
          <p>Loading rooms...</p>
        ) : !data.items.length ? (
          <p className="py-12 text-center text-muted">No matching rooms</p>
        ) : (
          data.items.map((r) => {
            const Icon = { group: Users, dm: Lock, lounge: Globe }[r.kind];
            return (
              <div
                key={r.id}
                className="grid grid-cols-[1fr_auto] items-center gap-2 py-4 sm:grid-cols-[2fr_1fr_1fr_7rem]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="rounded-full bg-accent-subtle p-2 text-accent-text">
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold" title={r.title}>
                      {r.title}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {kinds[r.kind]} {r.owner && " · @" + r.owner.username}
                    </div>
                  </div>
                </div>
                <div className="col-start-1 text-xs text-muted sm:col-auto">
                  {r._count.members} members · {r._count.messages} messages
                </div>
                <span
                  className={
                    "text-xs font-medium capitalize " +
                    (r.status === "active"
                      ? "text-online"
                      : r.status === "suspended"
                        ? "text-warning"
                        : "text-danger")
                  }
                >
                  {r.status}
                </span>

                  <Button
                    className="col-start-2 row-start-1 justify-self-end sm:col-auto sm:row-auto"
                    size="sm"
                    onClick={() => select(r)}
                  >
                    <Settings2 size={14} />
                    Manage
                  </Button>
              </div>
            );
          })
        )}
      </div>
      {data && (data.total > 20 || page > 1) && (
        <div className="mt-4 flex items-center justify-end gap-3">
          <Button size="icon" title="Previous" disabled={page === 1} onClick={() => go(page - 1)}>
            <ChevronLeft />
          </Button>
          {page} / {Math.ceil(data.total / 20)}
          <Button size="icon" title="Next" disabled={page * 20 >= data.total} onClick={() => go(page + 1)}>
            <ChevronRight />
          </Button>
        </div>
      )}
      {room && <Manage room={room} close={() => select(null)} />}
    </section>
  );
}

function Manage({ room, close }: { room: Item; close: () => void }) {
  const client = useQueryClient();
  const [busy, save] = useState(false),
    [confirm, ask] = useState(false),
    [duration, set] = useState(60);
  async function apply(change: Record<string, unknown>) {
    save(true);
    try {
      const res = await fetch(url, { method: "POST", body: JSON.stringify({ id: room.id, change }) });
      if (!res.ok) throw Error((await res.json()).error);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["admin", "rooms"] }),
        client.invalidateQueries({ queryKey: ["rooms"] }),
      ]);
      sileo.success({ title: change.action === "delete" ? "Room deleted" : "Room updated" });
      close();
    } catch (e) {
      sileo.error({ title: (e as Error).message });
    } finally {
      save(false);
    }
  }
  return (
    <Dialog
      open
      title="Manage room"
      dismissible={!busy}
      onOpenChange={close}
      className="max-h-[90dvh] max-w-md overflow-auto"
    >
      <div className="break-words text-sm font-semibold">{room.title}</div>
      <p className="mb-4 break-all text-xs text-muted">
        {kinds[room.kind]} · {room.id}
      </p>
      {room.kind !== "dm" && (
        <form
          className="grid gap-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void apply({
              action: "edit",
              title: form.get("title"),
              description: form.get("description"),
              allowMemberAdd: form.has("allow"),
            });
          }}
        >
          <label className="grid gap-1">
            Name
            <input
              name="title"
              required
              maxLength={LIMITS.maxRoomTitleLength}
              className={field}
              defaultValue={room.title}
            />
          </label>
          <label className="grid gap-1">
            Description
            <textarea
              name="description"
              maxLength={LIMITS.maxRoomDescriptionLength}
              className={field}
              defaultValue={room.description}
            />
          </label>
          {room.kind === "group" && (
            <label>
              <input type="checkbox" name="allow" defaultChecked={room.allowMemberAdd} /> Members can add people
            </label>
          )}
          <Button disabled={busy} type="submit" variant="primary">
            Save changes
          </Button>
        </form>
      )}
      <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
        <p className="font-medium capitalize">
          {room.status}
          {room.status === "suspended" && room.suspendedUntil
            ? " until " + new Date(room.suspendedUntil).toLocaleString()
            : ""}
        </p>
        {room.status !== "active" && (
          <Button disabled={busy} onClick={() => void apply({ action: "activate" })}>
            Reactivate
          </Button>
        )}
        {room.status !== "deactivated" && (
          <>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Suspension duration"
                className={field}
                value={duration}
                onChange={(e) => set(+e.target.value)}
              >
                <option value={60}>1 hour</option>
                <option value={1440}>24 hours</option>
                <option value={10080}>7 days</option>
                <option value={43200}>30 days</option>
              </select>
              <Button disabled={busy} onClick={() => void apply({ action: "suspend", minutes: duration })}>
                <Clock size={15} />
                Suspend
              </Button>
            </div>
            <Button disabled={busy} onClick={() => void apply({ action: "deactivate" })}>
              <Power size={15} />
              Deactivate until reactivated
            </Button>
          </>
        )}
        {room.kind !== "lounge" && (
          <div>
            <Button variant="ghost" className="text-danger" disabled={busy} onClick={() => ask(true)}>
              <Trash2 size={16} />
              Delete room
            </Button>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={ask}
        title="Delete room permanently?"
        description={
          "Delete " + room.title + " and all its messages, media and board for everyone? This cannot be undone."
        }
        destructive
        confirmLabel="Delete room"
        onConfirm={() => void apply({ action: "delete" })}
      />
    </Dialog>
  );
}
