"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Check, Eye, EyeOff, Lock, Search, ShieldCheck, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { AvatarCropDialog } from "@/components/ui/AvatarCropDialog";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, roomsApi, usersApi } from "@/features/chat/api";
import { useAuth } from "@/features/auth/store";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { LIMITS, type UserPublic } from "@/shared/chat";

export function CreateRoomDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const coarsePointer = useCoarsePointer();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [allowMemberAdd, setAllowMemberAdd] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [memberQuery, setMemberQuery] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<UserPublic[]>([]);
  const [pending, setPending] = useState(false);

  const searchQuery = useQuery({
    queryKey: ["users", "search", memberQuery],
    queryFn: () => usersApi.search(memberQuery),
    enabled: open,
    staleTime: 10_000,
  });

  const reset = () => {
    setTitle("");
    setDescription("");
    setPassword("");
    setShowPassword(false);
    setAllowMemberAdd(false);
    setMemberQuery("");
    setSelectedUsers([]);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(null);
    setAvatarPreview(null);
    setPendingCropFile(null);
  };

  const toggleUser = (candidate: UserPublic) => {
    setSelectedUsers((prev) =>
      prev.some((u) => u.id === candidate.id) ? prev.filter((u) => u.id !== candidate.id) : [...prev, candidate],
    );
  };

  const passwordValid = password.length >= LIMITS.minRoomPasswordLength;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || !title.trim() || !passwordValid) return;
    setPending(true);
    try {
      const { room } = await roomsApi.create({
        title: title.trim(),
        description: description.trim(),
        password,
        allowMemberAdd,
        memberUsernames: selectedUsers.map((u) => u.username),
      });

      if (avatarFile) {
        const { promise } = roomsApi.uploadAvatar(room.id, avatarFile);
        await promise.catch(() => undefined);
      }

      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({
        title: `Created private room "${room.title}"`,
        description: room.inviteCode ? `Invite code: ${room.inviteCode}` : undefined,
      });
      onOpenChange(false);
      reset();
      router.push(room.href);
    } catch (err) {
      sileo.error({ title: "Couldn't create room", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setPending(false);
    }
  };

  const candidates = (searchQuery.data?.users ?? []).filter((u) => u.id !== user?.id);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
      title={
        <span className="flex items-center gap-2">
          <Users className="size-4 text-accent-text" aria-hidden="true" /> New private room
        </span>
      }
      description="Protected by a room password and member add permissions."
      className="max-w-[450px]"
    >
      <form onSubmit={submit} className="space-y-3.5">
        <div className="flex items-center gap-3.5">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setPendingCropFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Choose room photo"
            className="group relative flex size-15 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-subtle text-accent-text ring-1 ring-inset ring-line transition-colors hover:bg-accent/25"
          >
            {avatarPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarPreview} alt="" className="size-full object-cover" />
            ) : (
              <Camera className="size-5" aria-hidden="true" />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="size-4" aria-hidden="true" />
            </span>
          </button>

          <div className="min-w-0 flex-1 space-y-2">
            <input
              name="roomTitle"
              autoFocus={!coarsePointer}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={LIMITS.maxRoomTitleLength}
              dir="auto"
              autoComplete="off"
              required
              placeholder="Private room name"
              className="h-10 w-full rounded-full bg-input-pill px-4 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
            />
            <input
              name="roomDescription"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={LIMITS.maxRoomDescriptionLength}
              dir="auto"
              autoComplete="off"
              placeholder="Description (optional)"
              className="h-9 w-full rounded-full bg-input-pill px-4 text-xs text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        {/* Mandatory Room Password */}
        <div className="space-y-1.5 rounded-[18px] bg-input-pill/75 p-3 ring-1 ring-inset ring-line">
          <label htmlFor="room-password" className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Lock className="size-3.5 text-accent-text" aria-hidden="true" />
            Room password <span className="text-danger">*</span>
          </label>
          <div className="relative flex items-center">
            <input
              id="room-password"
              name="roomPassword"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={LIMITS.minRoomPasswordLength}
              maxLength={LIMITS.maxRoomPasswordLength}
              autoComplete="new-password"
              required
              placeholder={`At least ${LIMITS.minRoomPasswordLength} characters…`}
              className="h-9 w-full rounded-full bg-surface pl-3.5 pr-10 text-xs text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide room password" : "Show room password"}
              className="absolute right-1.5 flex size-7 items-center justify-center rounded-full text-subtle transition-colors hover:bg-raised hover:text-ink"
            >
              {showPassword ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
            </button>
          </div>
          <p className="text-[11px] text-subtle">Anyone joining via invite code or link must enter this password.</p>
        </div>

        {/* Add-people permission toggle */}
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[16px] bg-input-pill/75 px-3.5 py-2.5 ring-1 ring-inset ring-line transition-colors hover:bg-raised/60">
          <span className="flex min-w-0 items-center gap-2.5">
            <ShieldCheck className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-ink">Allow all members to add people</span>
              <span className="block text-[11px] text-subtle">
                {allowMemberAdd ? "Any member can add others" : "Only admins & permitted members can add"}
              </span>
            </span>
          </span>
          <input
            type="checkbox"
            checked={allowMemberAdd}
            onChange={(e) => setAllowMemberAdd(e.target.checked)}
            className="size-4 shrink-0 accent-[var(--accent)]"
          />
        </label>

        {/* Initial members picker */}
        <div className="space-y-2">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 size-3.5 text-subtle" aria-hidden="true" />
            <input
              type="search"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="Add members now by @username or name…"
              className="h-9 w-full rounded-full bg-input-pill pl-9 pr-4 text-xs text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-accent"
            />
          </div>

          {selectedUsers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => toggleUser(u)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent-subtle py-0.5 pl-1 pr-2 text-xs font-medium text-accent-text hover:bg-accent/25"
                >
                  <Avatar name={u.displayName} src={u.avatarUrl} className="size-5 text-[9px]" />
                  <span>{u.displayName}</span>
                  <X className="size-3" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {candidates.length > 0 && (
            <ul className="max-h-32 space-y-0.5 overflow-y-auto rounded-[16px] bg-input-pill p-1.5">
              {candidates.map((u) => {
                const picked = selectedUsers.some((s) => s.id === u.id);
                return (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => toggleUser(u)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors",
                        picked ? "bg-accent-subtle" : "hover:bg-raised/80",
                      )}
                    >
                      <Avatar name={u.displayName} src={u.avatarUrl} className="size-8 text-[11px]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-ink" dir="auto">
                          {u.displayName}
                        </span>
                        <span className="block truncate text-[11px] text-subtle">@{u.username}</span>
                      </span>
                      <span
                        className={cn(
                          "flex size-5 items-center justify-center rounded-full border transition-colors",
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
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={pending || !title.trim() || !passwordValid}>
            {pending ? <Spinner className="size-4" /> : "Create private room"}
          </Button>
        </div>
      </form>
      <AvatarCropDialog
        file={pendingCropFile}
        title="Crop group photo"
        onCancel={() => setPendingCropFile(null)}
        onConfirm={(cropped) => {
          if (avatarPreview) URL.revokeObjectURL(avatarPreview);
          setAvatarFile(cropped);
          setAvatarPreview(URL.createObjectURL(cropped));
          setPendingCropFile(null);
        }}
      />
    </Dialog>
  );
}
