"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Camera,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Monitor,
  Shield,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError } from "@/features/chat/api";
import { cn } from "@/lib/cn";
import { formatFullDateTime } from "@/lib/format";
import { LIMITS, type AdminUserDetail, type ChatBgPreset } from "@/shared/chat";
import { adminApi } from "./api";

type TabId = "profile" | "security" | "moderation" | "rooms";

const BG_PRESETS: { value: ChatBgPreset; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "aurora", label: "Aurora" },
  { value: "ocean", label: "Ocean" },
  { value: "sunset", label: "Sunset" },
  { value: "emerald", label: "Emerald" },
  { value: "obsidian", label: "Obsidian" },
  { value: "custom", label: "Custom" },
];

const SUSPEND_PRESETS = [
  { label: "1 hour", minutes: 60 },
  { label: "24 hours", minutes: 60 * 24 },
  { label: "7 days", minutes: 60 * 24 * 7 },
  { label: "30 days", minutes: 60 * 24 * 30 },
];

const TABS: { id: TabId; label: string; icon: typeof UserIcon }[] = [
  { id: "profile", label: "Profile", icon: UserIcon },
  { id: "security", label: "Security", icon: KeyRound },
  { id: "moderation", label: "Moderation", icon: Ban },
  { id: "rooms", label: "Rooms", icon: Users },
];

function UserManageBody({
  target,
  isSelf,
  tab,
  setTab,
  onRefresh,
  onDeleted,
}: {
  target: AdminUserDetail;
  isSelf: boolean;
  tab: TabId;
  setTab: (tab: TabId) => void;
  onRefresh: () => Promise<void>;
  onDeleted: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(target.displayName);
  const [username, setUsername] = useState(target.username);
  const [bio, setBio] = useState(target.bio);
  const [isAdmin, setIsAdmin] = useState(target.isAdmin);
  const [bgPreset, setBgPreset] = useState<ChatBgPreset>(target.chatBackground.preset);
  const [bgBlur, setBgBlur] = useState(target.chatBackground.blur);
  const [bgDim, setBgDim] = useState(target.chatBackground.dim);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [revokeOnPassword, setRevokeOnPassword] = useState(true);
  const [savingPassword, setSavingPassword] = useState(false);

  const [modReason, setModReason] = useState(target.moderationReason ?? "");
  const [customSuspendUntil, setCustomSuspendUntil] = useState(
    target.suspendedUntil ? new Date(target.suspendedUntil).toISOString().slice(0, 16) : "",
  );
  const [savingMod, setSavingMod] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      await adminApi.updateUser(target.id, {
        displayName: displayName.trim(),
        username: username.trim(),
        bio: bio.trim(),
        isAdmin,
        chatBgPreset: bgPreset,
        chatBgBlur: bgBlur,
        chatBgDim: bgDim,
      });
      sileo.success({ title: "User profile updated" });
      await onRefresh();
    } catch (error) {
      sileo.error({
        title: "Couldn't update profile",
        description: error instanceof ApiError ? error.message : undefined,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadingAvatar(true);
    try {
      await adminApi.uploadUserAvatar(target.id, file);
      sileo.success({ title: "Avatar updated" });
      await onRefresh();
    } catch (error) {
      sileo.error({
        title: "Couldn't upload avatar",
        description: error instanceof ApiError ? error.message : undefined,
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleClearAvatar = async () => {
    try {
      await adminApi.updateUser(target.id, { clearAvatar: true });
      sileo.success({ title: "Avatar removed" });
      await onRefresh();
    } catch (error) {
      sileo.error({
        title: "Couldn't remove avatar",
        description: error instanceof ApiError ? error.message : undefined,
      });
    }
  };

  const handleClearChatBg = async () => {
    try {
      await adminApi.updateUser(target.id, { clearChatBg: true });
      sileo.success({ title: "Custom background cleared" });
      await onRefresh();
    } catch (error) {
      sileo.error({
        title: "Couldn't clear background",
        description: error instanceof ApiError ? error.message : undefined,
      });
    }
  };

  const handleResetPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!newPassword || savingPassword) return;
    setSavingPassword(true);
    try {
      await adminApi.updateUser(target.id, {
        newPassword,
        revokeSessionsOnPasswordChange: revokeOnPassword,
      });
      setNewPassword("");
      sileo.success({
        title: "Password updated",
        description: revokeOnPassword && !isSelf ? "All user sessions were signed out." : undefined,
      });
      await onRefresh();
    } catch (error) {
      sileo.error({
        title: "Couldn't change password",
        description: error instanceof ApiError ? error.message : undefined,
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId?: string) => {
    try {
      await adminApi.revokeSessions(target.id, sessionId);
      sileo.success({ title: sessionId ? "Session revoked" : "All sessions revoked" });
      await onRefresh();
    } catch (error) {
      sileo.error({
        title: "Couldn't revoke session",
        description: error instanceof ApiError ? error.message : undefined,
      });
    }
  };

  const handleModerate = async (payload: {
    status: "active" | "suspended" | "banned";
    suspendMinutes?: number | null;
    suspendedUntil?: string | null;
  }) => {
    if (savingMod) return;
    setSavingMod(true);
    try {
      await adminApi.updateUser(target.id, {
        ...payload,
        moderationReason: modReason.trim(),
      });
      const label =
        payload.status === "active"
          ? "Account restored to active"
          : payload.status === "banned"
            ? "User permanently banned"
            : "User suspended";
      sileo.success({ title: label });
      await onRefresh();
    } catch (error) {
      sileo.error({
        title: "Moderation action failed",
        description: error instanceof ApiError ? error.message : undefined,
      });
    } finally {
      setSavingMod(false);
    }
  };

  const handleDeleteUser = async () => {
    try {
      await adminApi.deleteUser(target.id);
      sileo.success({ title: `Deleted @${target.username}` });
      onDeleted();
    } catch (error) {
      sileo.error({
        title: "Couldn't delete user",
        description: error instanceof ApiError ? error.message : undefined,
      });
    }
  };

  const handleRemoveMembership = async (roomId: string, roomTitle: string) => {
    try {
      await adminApi.removeMembership(target.id, roomId);
      sileo.success({ title: `Removed from ${roomTitle}` });
      await onRefresh();
    } catch (error) {
      sileo.error({
        title: "Couldn't remove from room",
        description: error instanceof ApiError ? error.message : undefined,
      });
    }
  };

  return (
    <>
      <div className="space-y-4">
        {/* Header summary strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-raised/60 p-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative shrink-0">
              <Avatar name={target.displayName} src={target.avatarUrl} className="size-12" />
              {target.online && (
                <span className="absolute bottom-0 right-0 size-3 rounded-full bg-online ring-2 ring-surface" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-ink">{target.displayName}</span>
                {target.isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-semibold text-accent-text">
                    <Shield className="size-3" /> Admin
                  </span>
                )}
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize",
                    target.status === "active" && "bg-online/15 text-online",
                    target.status === "suspended" && "bg-warning/15 text-warning",
                    target.status === "banned" && "bg-danger-subtle text-danger",
                  )}
                >
                  {target.status}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {target.counts.messages} messages · {target.counts.rooms} rooms · {target.counts.sessions} active sessions
              </p>
            </div>
          </div>
          <div className="text-right text-[11px] text-subtle">
            <p>Joined {formatFullDateTime(target.createdAt)}</p>
            <p>Last seen {formatFullDateTime(target.lastSeenAt)}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 rounded-full bg-input-pill p-1" role="tablist">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                tab === id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1: PROFILE & APPEARANCE */}
        {tab === "profile" && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <Avatar name={target.displayName} src={target.avatarUrl} className="size-14 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">Profile photo</p>
                <p className="text-xs text-muted">Upload a new avatar or remove the current one.</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingAvatar ? <Spinner className="size-3.5" /> : <Camera className="size-3.5" />}
                  Upload
                </Button>
                {target.avatarUrl && (
                  <Button size="sm" variant="ghost" onClick={() => void handleClearAvatar()}>
                    Remove
                  </Button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="admin-edit-name" className="mb-1 block text-xs font-medium text-muted">
                  Display name
                </label>
                <input
                  id="admin-edit-name"
                  type="text"
                  required
                  maxLength={LIMITS.maxNameLength}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-10 w-full rounded-xl bg-input-pill px-3.5 text-sm text-ink outline-none ring-1 ring-line focus:ring-accent"
                />
              </div>
              <div>
                <label htmlFor="admin-edit-username" className="mb-1 block text-xs font-medium text-muted">
                  Username
                </label>
                <input
                  id="admin-edit-username"
                  type="text"
                  required
                  minLength={LIMITS.minUsernameLength}
                  maxLength={LIMITS.maxUsernameLength}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-10 w-full rounded-xl bg-input-pill px-3.5 font-mono text-sm text-ink outline-none ring-1 ring-line focus:ring-accent"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-edit-bio" className="mb-1 block text-xs font-medium text-muted">
                Bio
              </label>
              <textarea
                id="admin-edit-bio"
                rows={2}
                maxLength={LIMITS.maxBioLength}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full resize-none rounded-xl bg-input-pill px-3.5 py-2 text-sm text-ink outline-none ring-1 ring-line focus:ring-accent"
              />
            </div>

            <div className="space-y-3 rounded-2xl border border-line bg-raised/40 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink">Chat Background Settings</p>
                {target.chatBackground.imageUrl && (
                  <Button size="sm" variant="ghost" onClick={() => void handleClearChatBg()}>
                    Clear custom image
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="admin-bg-preset" className="mb-1 block text-[11px] font-medium text-muted">
                    Preset
                  </label>
                  <select
                    id="admin-bg-preset"
                    value={bgPreset}
                    onChange={(e) => setBgPreset(e.target.value as ChatBgPreset)}
                    className="h-9 w-full rounded-xl bg-surface px-2.5 text-xs text-ink outline-none ring-1 ring-line focus:ring-accent"
                  >
                    {BG_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="admin-bg-blur" className="mb-1 block text-[11px] font-medium text-muted">
                    Blur ({bgBlur}px)
                  </label>
                  <input
                    id="admin-bg-blur"
                    type="range"
                    min={0}
                    max={20}
                    value={bgBlur}
                    onChange={(e) => setBgBlur(Number(e.target.value))}
                    className="mt-2 w-full accent-accent"
                  />
                </div>
                <div>
                  <label htmlFor="admin-bg-dim" className="mb-1 block text-[11px] font-medium text-muted">
                    Dim ({bgDim}%)
                  </label>
                  <input
                    id="admin-bg-dim"
                    type="range"
                    min={0}
                    max={80}
                    value={bgDim}
                    onChange={(e) => setBgDim(Number(e.target.value))}
                    className="mt-2 w-full accent-accent"
                  />
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line bg-raised/50 px-3.5 py-2.5">
              <span>
                <span className="block text-sm font-medium text-ink">Administrator role</span>
                <span className="block text-xs text-muted">
                  {isSelf ? "Cannot remove if you are the only admin" : "Full access to manage all users"}
                </span>
              </span>
              <input
                type="checkbox"
                checked={isAdmin}
                onChange={(e) => setIsAdmin(e.target.checked)}
                className="size-4 accent-accent"
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="submit" variant="primary" disabled={savingProfile}>
                {savingProfile && <Spinner className="size-4" />}
                Save changes
              </Button>
            </div>
          </form>
        )}

        {/* TAB 2: SECURITY & SESSIONS */}
        {tab === "security" && (
          <div className="space-y-4">
            <form onSubmit={handleResetPassword} className="space-y-3 rounded-2xl border border-line bg-raised/40 p-3.5">
              <p className="text-sm font-semibold text-ink">Set / Reset Password</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  required
                  minLength={LIMITS.minPasswordLength}
                  maxLength={LIMITS.maxPasswordLength}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={`New password (min ${LIMITS.minPasswordLength} chars)`}
                  autoComplete="new-password"
                  className="h-10 flex-1 rounded-xl bg-surface px-3.5 text-sm text-ink outline-none ring-1 ring-line focus:ring-accent"
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={savingPassword || newPassword.length < LIMITS.minPasswordLength}
                >
                  {savingPassword && <Spinner className="size-4" />}
                  Update password
                </Button>
              </div>
              {!isSelf && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={revokeOnPassword}
                    onChange={(e) => setRevokeOnPassword(e.target.checked)}
                    className="size-3.5 accent-accent"
                  />
                  Sign out all existing sessions after changing password
                </label>
              )}
            </form>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">Active Sessions ({target.sessions.length})</p>
                {target.sessions.length > 0 && !isSelf && (
                  <Button size="sm" variant="danger" onClick={() => void handleRevokeSession()}>
                    <LogOut className="size-3.5" /> Revoke all
                  </Button>
                )}
              </div>
              {target.sessions.length === 0 ? (
                <p className="rounded-xl border border-line bg-raised/30 px-3.5 py-5 text-center text-xs text-muted">
                  No active sessions
                </p>
              ) : (
                <ul className="max-h-56 space-y-1.5 overflow-y-auto">
                  {target.sessions.map((session) => (
                    <li
                      key={session.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Monitor className="size-4 shrink-0 text-subtle" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-ink">{session.userAgent}</p>
                          <p className="text-[11px] text-subtle">
                            IP: {session.ipAddress} · Last active {formatFullDateTime(session.lastUsedAt)}
                          </p>
                        </div>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => void handleRevokeSession(session.id)}>
                        Revoke
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MODERATION */}
        {tab === "moderation" && (
          <div className="space-y-4">
            {isSelf ? (
              <p className="rounded-2xl border border-line bg-raised/50 p-4 text-sm text-muted">
                You cannot suspend, ban, or delete your own admin account from this panel.
              </p>
            ) : (
              <>
                <div>
                  <label htmlFor="admin-mod-reason" className="mb-1 block text-xs font-medium text-muted">
                    Reason (shown to user when signing in)
                  </label>
                  <input
                    id="admin-mod-reason"
                    type="text"
                    maxLength={300}
                    value={modReason}
                    onChange={(e) => setModReason(e.target.value)}
                    placeholder="e.g. Violation of community rules, spam, etc."
                    className="h-10 w-full rounded-xl bg-input-pill px-3.5 text-sm text-ink outline-none ring-1 ring-line focus:ring-accent"
                  />
                </div>

                <div className="space-y-2.5 rounded-2xl border border-line bg-raised/40 p-3.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Clock className="size-4 text-warning" /> Temporary Suspension
                  </div>
                  <p className="text-xs text-muted">
                    Suspending immediately signs out the user and blocks access until the chosen time.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SUSPEND_PRESETS.map((preset) => (
                      <Button
                        key={preset.minutes}
                        size="sm"
                        variant="secondary"
                        disabled={savingMod}
                        onClick={() =>
                          void handleModerate({ status: "suspended", suspendMinutes: preset.minutes })
                        }
                      >
                        Suspend {preset.label}
                      </Button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="datetime-local"
                      value={customSuspendUntil}
                      onChange={(e) => setCustomSuspendUntil(e.target.value)}
                      className="h-9 rounded-xl bg-surface px-3 text-xs text-ink outline-none ring-1 ring-line focus:ring-accent"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={savingMod || !customSuspendUntil}
                      onClick={() =>
                        void handleModerate({
                          status: "suspended",
                          suspendedUntil: new Date(customSuspendUntil).toISOString(),
                        })
                      }
                    >
                      Suspend until date
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-raised/40 p-3.5">
                  <div>
                    <p className="text-sm font-semibold text-ink">Account Status</p>
                    <p className="text-xs text-muted">
                      {target.status === "banned"
                        ? "This user is permanently banned."
                        : target.status === "suspended"
                          ? `Suspended${target.suspendedUntil ? ` until ${formatFullDateTime(target.suspendedUntil)}` : ""}.`
                          : "Account is currently active."}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {target.status !== "active" && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={savingMod}
                        onClick={() => void handleModerate({ status: "active" })}
                      >
                        <CheckCircle2 className="size-4" /> Restore to Active
                      </Button>
                    )}
                    {target.status !== "banned" && (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={savingMod}
                        onClick={() => void handleModerate({ status: "banned" })}
                      >
                        <Ban className="size-4" /> Ban permanently
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger-subtle/50 p-3.5">
                  <div>
                    <p className="text-sm font-semibold text-danger">Permanently Delete Account</p>
                    <p className="text-xs text-muted">
                      Deletes user, messages, attachments, sessions, and avatar permanently.
                    </p>
                  </div>
                  <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="size-4" /> Delete user
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: ROOMS */}
        {tab === "rooms" && (
          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-ink">Room Memberships ({target.memberships.length})</p>
            {target.memberships.length === 0 ? (
              <p className="rounded-xl border border-line bg-raised/30 px-3.5 py-6 text-center text-xs text-muted">
                Not a member of any rooms.
              </p>
            ) : (
              <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                {target.memberships.map((m) => {
                  const removable = m.kind !== "lounge" && m.kind !== "saved";
                  return (
                    <li
                      key={m.roomId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{m.title}</p>
                        <p className="text-[11px] text-subtle">
                          {m.kind.toUpperCase()} · Role: {m.role} · Joined {formatFullDateTime(m.joinedAt)}
                        </p>
                      </div>
                      {removable && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleRemoveMembership(m.roomId, m.title)}
                        >
                          <X className="size-3.5" /> Remove
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete @${target.username}?`}
        description="This permanently deletes their account, all sent messages, uploaded media, Saved Messages, and sessions. This action cannot be undone."
        confirmLabel="Delete permanently"
        destructive
        onConfirm={() => void handleDeleteUser()}
      />
    </>
  );
}

export function UserManageDialog({
  userId,
  currentAdminId,
  open,
  onOpenChange,
  onMutated,
}: {
  userId: string | null;
  currentAdminId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMutated: () => void;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabId>("profile");

  const detailQuery = useQuery({
    queryKey: ["admin", "user", userId],
    queryFn: () => adminApi.getUser(userId!),
    enabled: open && !!userId,
  });

  const target = detailQuery.data?.user ?? null;

  const refreshDetail = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "user", userId] });
    onMutated();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setTab("profile");
        onOpenChange(next);
      }}
      title={target ? `Manage ${target.displayName}` : "Manage user"}
      description={target ? `@${target.username} · ID: ${target.id}` : "Loading user details…"}
      className="max-h-[88dvh] max-w-2xl overflow-y-auto"
    >
      {detailQuery.isPending || !target ? (
        <div className="flex items-center justify-center py-12">
          <Spinner className="size-6 text-accent" />
        </div>
      ) : (
        <UserManageBody
          key={`${target.id}-${detailQuery.dataUpdatedAt}`}
          target={target}
          isSelf={target.id === currentAdminId}
          tab={tab}
          setTab={setTab}
          onRefresh={refreshDetail}
          onDeleted={() => {
            onMutated();
            onOpenChange(false);
          }}
        />
      )}
    </Dialog>
  );
}
