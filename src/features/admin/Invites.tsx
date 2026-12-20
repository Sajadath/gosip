import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, Copy, Trash2, Search, Shuffle, KeyRound, ChevronLeft, ChevronRight } from "lucide-react";
import { sileo } from "sileo";
import { Switch } from "radix-ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import type { RegistrationInvite } from "@prisma/client";

type Invite = Omit<RegistrationInvite, "createdAt"> & { createdAt: string };
type Page = { items: Invite[]; count: number; active: number; total: number };
const url = "/api/admin/invites";
export function Invites({ policy, refresh }: { policy: string; refresh: () => Promise<unknown> }) {
  const [code, setCode] = useState("");
  const [query, search] = useState("");
  const [q, setQ] = useState("");
  const [page, go] = useState(1);
  const [status, filter] = useState("all");
  const [removing, remove] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(query.trim());
      go(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);
  const { data, isError, refetch } = useQuery({
    queryKey: ["admin", "invites", q, status, page],
    staleTime: 0,
    refetchInterval: 30000,
    queryFn: async ({ signal }): Promise<Page> => {
      const res = await fetch(url + "?" + new URLSearchParams({ q, status, page: String(page) }), { signal });
      if (!res.ok) throw Error();
      return res.json();
    },
  });
  async function update(method: string, body: object) {
    setBusy(true);
    try {
      const res = await fetch(url, { method, body: JSON.stringify(body) });
      if (!res.ok) throw Error((await res.json()).error);
      if (method === "POST") {
        setCode("");
        search("");
        setQ("");
        filter("all");
        go(1);
      } else if (page > 1 && data?.items.length === 1 && (method === "DELETE" || status !== "all")) go(page - 1);
      await Promise.all([client.invalidateQueries({ queryKey: ["admin", "invites"] }), refresh()]);
      sileo.success({
        title:
          method === "POST" ? "Invite code created" : method === "DELETE" ? "Invite deleted" : "Status updated",
      });
    } catch (e) {
      sileo.error({ title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-7 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Invite codes</h2>
          <p className="text-xs text-muted">{data ? data.active + " active · " + data.count + " total" : ""}</p>
        </div>
        <form
          className="flex w-full items-center gap-2 sm:w-auto"
          onSubmit={(e) => {
            e.preventDefault();
            void update("POST", { code: code.trim() });
          }}
        >
          <div className="flex min-w-0 flex-1 items-center rounded-full border border-line-strong bg-surface pl-4 pr-1 focus-within:border-accent">
            <input
              aria-label="New invite code"
              placeholder="New invite code"
              className="min-w-0 flex-1 bg-transparent outline-none"
              required
              value={code}
              pattern="[A-Za-z0-9_\-]{4,64}"
              maxLength={64}
              title="4 to 64 letters, numbers, underscores or hyphens"
              autoComplete="off"
              onChange={(e) => setCode(e.target.value)}
            />
            <Button
              size="icon"
              variant="ghost"
              title="Generate random code"
              aria-label="Generate random code"
              onClick={() => setCode(crypto.randomUUID().slice(0, 13).toUpperCase())}
            >
              <Shuffle />
            </Button>
          </div>
          <Button type="submit" variant="primary" disabled={busy || !code.trim()}>
            <Plus size={16} />
            Add code
          </Button>
        </form>
      </div>
      {policy === "invite" && data?.active === 0 && (
        <p className="mt-3 text-danger">Nobody can register until a code is active.</p>
      )}
      {policy !== "invite" && !!data?.count && (
        <p className="mt-3 text-muted">Codes are only required in Invite only mode.</p>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <label className="flex h-10 w-full items-center gap-2 rounded-full bg-surface px-4 sm:w-80">
          <Search className="text-muted" size={16} />
          <input
            className="min-w-0 flex-1 bg-transparent outline-none"
            aria-label="Search code or creator"
            type="search"
            maxLength={128}
            placeholder="Search code or creator"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="flex rounded-full bg-surface p-1">
          {["all", "active", "disabled"].map((v) => (
            <button
              key={v}
              aria-pressed={status === v}
              className="relative px-4 py-2 text-xs font-semibold capitalize"
              onClick={() => {
                go(1);
                filter(v);
              }}
            >
              {v === status && (
                <motion.span layoutId="invite-filter" className="absolute inset-0 rounded-full bg-accent-subtle" />
              )}
              <span className="relative">{v}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 divide-y divide-line border-y border-line">
        <div className="hidden grid-cols-[2fr_2fr_1fr_9rem_3rem] gap-3 py-3 text-xs font-medium text-muted md:grid">
          <span>Code</span>
          <span>Created by</span>
          <span>Signups</span>
          <span>Status</span>
        </div>
        {isError ? (
          <Button onClick={() => void refetch()}>Retry</Button>
        ) : !data ? (
          <p className="py-8 text-center">Loading codes...</p>
        ) : !data.items.length ? (
          <div className="py-10 text-center text-muted">
            <KeyRound className="mx-auto mb-2" />
            {data.count ? "No matching codes" : "No invite codes yet"}
          </div>
        ) : (
          data.items.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-3 md:grid-cols-[2fr_2fr_1fr_9rem_3rem]"
            >
              <div className="flex min-w-0 items-center gap-1">
                <code className="break-all font-semibold">{item.code}</code>
                <Button
                  title="Copy code"
                  aria-label="Copy code"
                  size="icon-sm"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(item.code);
                      sileo.success({ title: "Copied" });
                    } catch {
                      sileo.error({ title: "Clipboard unavailable" });
                    }
                  }}
                >
                  <Copy />
                </Button>
              </div>
              <div className="col-start-1 min-w-0 break-words md:col-auto">
                <span className="text-muted md:hidden">By </span>
                {item.displayName}
                {item.displayName !== item.username && <span className="text-muted"> @{item.username}</span>}
                <div className="text-xs text-muted">{new Date(item.createdAt).toLocaleDateString()}</div>
              </div>
              <span className="text-xs tabular-nums md:text-sm">
                {item.uses}
                <span className="md:hidden"> signups</span>
              </span>
              <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 text-xs md:col-auto md:row-auto md:justify-start">
                <Switch.Root
                  disabled={busy}
                  aria-label={"Enable " + item.code}
                  checked={item.enabled}
                  onCheckedChange={(enabled) => void update("PATCH", { id: item.id, enabled })}
                  className="flex h-5 w-9 items-center rounded-full bg-subtle px-0.5 transition-colors data-[state=checked]:bg-accent"
                >
                  <Switch.Thumb className="size-4 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-4" />
                </Switch.Root>
                <span className={item.enabled ? "text-online" : "text-muted"}>
                  {item.enabled ? "Active" : "Disabled"}
                </span>
              </div>
              <Button
                size="icon"
                variant="ghost"
                title="Delete code"
                aria-label={"Delete " + item.code}
                disabled={busy}
                className="col-start-2 row-start-2 justify-self-end hover:text-danger md:col-auto md:row-auto"
                onClick={() => remove(item)}
              >
                <Trash2 />
              </Button>
            </motion.div>
          ))
        )}
      </div>
      {data && data.total > 15 && (
        <div className="mt-3 flex items-center justify-end gap-3">
          <Button size="icon" title="Previous" disabled={page === 1} onClick={() => go(page - 1)}>
            <ChevronLeft />
          </Button>
          {page} / {Math.ceil(data.total / 15)}
          <Button size="icon" title="Next" disabled={page * 15 >= data.total} onClick={() => go(page + 1)}>
            <ChevronRight />
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open) remove(null);
        }}
        title="Delete invite code?"
        description={
          <span className="break-all">
            {removing?.code} will stop working immediately. Existing accounts won’t change.
          </span>
        }
        destructive
        confirmLabel="Delete"
        onConfirm={() => removing && void update("DELETE", { id: removing.id })}
      />
    </section>
  );
}
