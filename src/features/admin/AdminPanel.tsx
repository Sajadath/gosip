"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ApiError } from "@/features/chat/api";
import { cn } from "@/lib/cn";
import { formatFullDateTime } from "@/lib/format";
import type { AdminUserSummary } from "@/shared/chat";
import { adminApi } from "./api";
import { CreateUserDialog } from "./CreateUserDialog";
import { UserManageDialog } from "./UserManageDialog";

type FilterTab = "all" | "active" | "suspended" | "deactivated" | "banned" | "admins";

const FILTERS: { id: FilterTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "suspended", label: "Suspended" },
  {id:"deactivated",label:"Deactivated"},
  { id: "banned", label: "Banned" },
  { id: "admins", label: "Admins" },
];

import {AdminSections,type Section} from "./AdminSections"
export function AdminPanel({
  adminUsername,
  adminUserId,
  isEnvAdmin,
}: {
  adminUsername: string;
  adminUserId: string | null;
  isEnvAdmin: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [section,change]=useState<Section>('users')
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [quickDeleteTarget, setQuickDeleteTarget] = useState<AdminUserSummary | null>(null);

  const usersQuery = useQuery({
    queryKey: ["admin", "users", { q: search.trim(), filter, page, pageSize }],
    enabled:section==="users",
    queryFn: () => adminApi.listUsers({ q: search.trim(), filter, page, pageSize }),
    staleTime: 10_000,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin"] });
  };

  const handleAdminLogout = async () => {
    await adminApi.logout().catch(() => undefined);
    queryClient.removeQueries({ queryKey: ["admin"] });
    router.refresh();
  };

  const handleQuickMod = async (target: AdminUserSummary, status: "active" | "banned" | "suspended") => {
    try {
      await adminApi.updateUser(target.id, {
        status,
        ...(status === "suspended" ? { suspendMinutes: 60 * 24 } : {}),
      });
      sileo.success({
        title:
          status === "active"
            ? `Restored @${target.username}`
            : status === "banned"
              ? `Banned @${target.username}`
              : `Suspended @${target.username} for 24h`,
      });
      refresh();
    } catch (error) {
      sileo.error({
        title: "Action failed",
        description: error instanceof ApiError ? error.message : undefined,
      });
    }
  };

  const handleQuickDelete = async () => {
    if (!quickDeleteTarget) return;
    try {
      await adminApi.deleteUser(quickDeleteTarget.id);
      sileo.success({ title: `Deleted @${quickDeleteTarget.username}` });
      setQuickDeleteTarget(null);
      refresh();
    } catch (error) {
      sileo.error({
        title: "Couldn't delete user",
        description: error instanceof ApiError ? error.message : undefined,
      });
    }
  };

  const stats = usersQuery.data?.stats;
  const storage = usersQuery.data?.storage;
  const users = usersQuery.data?.users ?? [];
  const total = usersQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Top bar */}
        <header className="tg-island mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3">
            <Link
              href="/chat"
              className="flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
              aria-label="Back to chat"
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <Shield className="size-4 text-accent-text" aria-hidden="true" />
                <h1 className="text-base font-bold tracking-tight sm:text-lg">Gosip Admin Panel</h1>
                <span className="rounded-full bg-accent-subtle px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-text">
                  {adminUsername}
                </span>
              </div>

            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {section==="users"&&<>
            <Button
              size="sm"
              variant="secondary"
              onClick={refresh}
              disabled={usersQuery.isFetching}
              aria-label="Refresh users"
            >
              <RefreshCw className={cn("size-3.5", usersQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
            <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
              <UserPlus className="size-3.5" />
              New user
            </Button>
            </>}
            {isEnvAdmin && (
              <Button size="sm" variant="ghost" onClick={() => void handleAdminLogout()} title="Sign out of Admin Panel">
                <LogOut className="size-3.5" />
                Sign out
              </Button>
            )}
          </div>
        </header>
        <AdminSections section={section} change={change}/>
        {section==="users"&&<>

        {/* Ephemeral storage warning when deployed on Railway without a Volume */}
        {storage?.ephemeralWarning && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-[18px] border border-danger/35 bg-danger-subtle px-4 py-3 text-sm text-ink"
          >
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold text-danger">No persistent Railway Volume mounted</p>
              <p className="mt-0.5 text-xs text-muted">
                The SQLite database (<code className="font-mono">{storage.dataDir}/gosip.db</code>) is currently on
                ephemeral container storage and will reset on every push/redeploy. Attach a Volume in Railway
                (Service → Volumes → Add Volume → Mount Path: <code className="font-mono">/app/data</code>).
              </p>
            </div>
          </div>
        )}

        {/* Stats grid */}
        <section aria-label="Overview statistics" className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Total Users", value: stats?.totalUsers ?? "—", icon: Users, accent: "text-ink" },
            { label: "Online Now", value: stats?.onlineUsers ?? "—", icon: Wifi, accent: "text-online" },
            { label: "Admins", value: stats?.adminUsers ?? "—", icon: Shield, accent: "text-accent-text" },
            { label: "Suspended", value: stats?.suspendedUsers ?? "—", icon: Clock, accent: "text-warning" },
            { label: "Banned", value: stats?.bannedUsers ?? "—", icon: Ban, accent: "text-danger" },
            { label: "Messages", value: stats?.totalMessages ?? "—", icon: MessageSquare, accent: "text-muted" },
          ].map(({ label, value, icon: Icon, accent }) => (
            <div key={label} className="tg-island rounded-[18px] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-subtle">{label}</span>
                <Icon className={cn("size-3.5", accent)} aria-hidden="true" />
              </div>
              <p className={cn("mt-1.5 text-2xl font-bold tabular-nums tracking-tight", accent)}>{value}</p>
            </div>
          ))}
        </section>

        {/* Main table island */}
        <section className="tg-island overflow-hidden rounded-[22px]">
          {/* Search & filter toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
            <div className="relative flex min-w-[220px] flex-1 max-w-md items-center">
              <Search className="pointer-events-none absolute left-3.5 size-4 text-subtle" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, @username, bio, or ID…"
                aria-label="Search users"
                className="h-10 w-full rounded-full bg-input-pill pl-10 pr-8 text-sm text-ink outline-none ring-1 ring-transparent transition focus:ring-accent"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 flex size-6 items-center justify-center rounded-full text-subtle hover:bg-raised hover:text-ink"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-full bg-input-pill p-1" role="tablist" aria-label="Filter users">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  onClick={() => {
                    setFilter(f.id);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    filter === f.id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Responsive accessible data table */}
          {usersQuery.isPending ? (
            <div className="flex items-center justify-center py-16">
              <Spinner className="size-6 text-accent" />
            </div>
          ) : usersQuery.isError ? (
            <div className="p-8 text-center text-sm text-danger">
              {usersQuery.error instanceof ApiError ? usersQuery.error.message : "Failed to load users."}
            </div>
          ) : users.length === 0 ? (
            <div className="p-12 text-center text-sm text-muted">No users match your search or filter.</div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="admin-users-caption"
              className="admin-table-wrap overflow-auto max-h-[65vh] focus:outline-none"
            >
              <table className="admin-users-table w-full border-separate border-spacing-0 text-left text-sm">
                <caption id="admin-users-caption" className="sr-only">
                  Registered Gosip users
                </caption>
                <thead className="sticky top-0 z-10 bg-surface/95 backdrop-blur-sm">
                  <tr className="border-b border-line text-[11.5px] font-semibold uppercase tracking-wider text-subtle">
                    <th scope="col" className="border-b border-line px-4 py-3">User</th>
                    <th scope="col" className="border-b border-line px-4 py-3">Status</th>
                    <th scope="col" className="border-b border-line px-4 py-3">Activity</th>
                    <th scope="col" className="border-b border-line px-4 py-3">Last Seen</th>
                    <th scope="col" className="border-b border-line px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {users.map((item) => {
                    const isSelf = adminUserId !== null && item.id === adminUserId;
                    const protectedAdmin=item.isAdmin&&!isSelf&&!isEnvAdmin
                    return (
                      <tr key={item.id} className="transition-colors hover:bg-raised/50">
                        <th scope="row" className="border-b border-line px-4 py-3 font-normal">
                          <div className="flex items-center gap-3">
                            <span className="relative shrink-0">
                              <Avatar name={item.displayName} src={item.avatarUrl} className="size-10" />
                              {item.online && (
                                <span
                                  aria-label="Online"
                                  className="absolute bottom-0 right-0 size-2.5 rounded-full bg-online ring-2 ring-surface"
                                />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-ink">{item.displayName}</span>
                                {item.isAdmin && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-subtle px-1.5 py-0.5 text-[10px] font-semibold text-accent-text">
                                    <Shield className="size-2.5" /> Admin
                                  </span>
                                )}
                                {isSelf && (
                                  <span className="rounded-full bg-raised px-1.5 py-0.5 text-[10px] font-medium text-subtle">
                                    You
                                  </span>
                                )}
                              </div>
                              <p className="truncate font-mono text-xs text-muted">@{item.username}</p>
                            </div>
                          </div>
                        </th>

                        <td data-label="Status" className="border-b border-line px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
                              item.status === "active" && "bg-online/15 text-online",
                              (item.status === "suspended"||item.status==="deactivated") && "bg-warning/15 text-warning",
                              item.status === "banned" && "bg-danger-subtle text-danger",
                            )}
                          >
                            {item.status}
                          </span>
                          {item.status === "suspended" && item.suspendedUntil && (
                            <p className="mt-0.5 text-[11px] text-subtle">
                              Until {formatFullDateTime(item.suspendedUntil)}
                            </p>
                          )}
                          {item.moderationReason && (
                            <p className="mt-0.5 max-w-[200px] truncate text-[11px] text-muted" title={item.moderationReason}>
                              {item.moderationReason}
                            </p>
                          )}
                        </td>

                        <td data-label="Activity" className="border-b border-line px-4 py-3 text-xs tabular-nums text-muted">
                          <p>{item.counts.messages} msgs · {item.counts.rooms} rooms</p>
                          <p className="text-[11px] text-subtle">{item.counts.sessions} active sessions</p>
                        </td>

                        <td data-label="Last Seen" className="border-b border-line px-4 py-3 text-xs tabular-nums text-muted">
                          <p>{item.online ? "Online now" : formatFullDateTime(item.lastSeenAt)}</p>
                          <p className="text-[11px] text-subtle">Joined {formatFullDateTime(item.createdAt)}</p>
                        </td>

                        <td data-label="Actions" className="border-b border-line px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
{protectedAdmin?<span className="text-xs text-muted">Root only</span>:                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setSelectedUserId(item.id)}
                            >
                              <Settings2 className="size-3.5" />
                              Manage
                            </Button>}

                            {!protectedAdmin&&!isSelf && (
                              <>
                                {item.status === "active" ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    title="Suspend for 24 hours"
                                    onClick={() => void handleQuickMod(item, "suspended")}
                                  >
                                    <Clock className="size-3.5 text-warning" />
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    title="Restore to active"
                                    onClick={() => void handleQuickMod(item, "active")}
                                  >
                                    <CheckCircle2 className="size-3.5 text-online" />
                                  </Button>
                                )}

                                {item.status !== "banned" && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    title="Ban permanently"
                                    onClick={() => void handleQuickMod(item, "banned")}
                                  >
                                    <Ban className="size-3.5 text-danger" />
                                  </Button>
                                )}

                                <Button
                                  size="sm"
                                  variant="ghost"
                                  title="Delete user permanently"
                                  onClick={() => setQuickDeleteTarget(item)}
                                >
                                  <Trash2 className="size-3.5 text-danger" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-xs text-muted">
            <span>
              Showing {users.length} of {total} user{total === 1 ? "" : "s"}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="tabular-nums">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </section>
        </>}
      </div>

      <CreateUserDialog root={isEnvAdmin} open={createOpen} onOpenChange={setCreateOpen} onCreated={refresh} />

      <UserManageDialog root={isEnvAdmin}
        userId={selectedUserId}
        currentAdminId={adminUserId ?? ""}
        open={!!selectedUserId}
        onOpenChange={(open) => {
          if (!open) setSelectedUserId(null);
        }}
        onMutated={refresh}
      />

      <ConfirmDialog
        open={!!quickDeleteTarget}
        onOpenChange={(open) => {
          if (!open) setQuickDeleteTarget(null);
        }}
        title={quickDeleteTarget ? `Delete @${quickDeleteTarget.username}?` : "Delete user?"}
        description="This permanently deletes their account, messages, uploaded files, and sessions. This cannot be undone."
        confirmLabel="Delete permanently"
        destructive
        onConfirm={() => void handleQuickDelete()}
      />
    </div>
  );
}
