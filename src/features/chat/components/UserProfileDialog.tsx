"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Bookmark,
  Check,
  Copy,
  Crown,
  MessageSquare,
  Shield,
  ShieldOff,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as RadixDialog } from "radix-ui";
import { useState } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Spinner } from "@/components/ui/Spinner";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import type { RoomInfo } from "@/shared/chat";
import { ApiError, chatApi, roomsApi, usersApi } from "../api";
import { useLightbox } from "../stores/lightbox";
import { useRoomUi } from "../stores/room";

export function UserProfileDialog({ room }: { room: RoomInfo }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useRoomUi((state) => state.profileUserId);
  const openProfile = useRoomUi((state) => state.openProfile);
  const members = useRoomUi((state) => state.members);
  const setMembers = useRoomUi((state) => state.setMembers);

  const [openingDm, setOpeningDm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [acting, setActing] = useState(false);

  const profileQuery = useQuery({
    queryKey: ["users", "profile", userId],
    queryFn: () => usersApi.get(userId!),
    enabled: !!userId,
    staleTime: 15_000,
  });

  const target = profileQuery.data?.user;
  const isSelf = profileQuery.data?.isSelf ?? false;
  const memberRecord = userId ? members.find((m) => m.id === userId) : undefined;
  const myRole = room.myRole ?? "member";
  const isGroup = room.kind === "group";

  const canManageRole = isGroup && myRole === "owner" && !isSelf && !!memberRecord && memberRecord.role !== "owner";
  const canToggleAddPerm =
    isGroup &&
    !isSelf &&
    !!memberRecord &&
    memberRecord.role === "member" &&
    (myRole === "owner" || myRole === "admin");
  const canKick =
    isGroup &&
    !isSelf &&
    !!memberRecord &&
    memberRecord.role !== "owner" &&
    (myRole === "owner" || (myRole === "admin" && memberRecord.role === "member"));

  const startMessage = async () => {
    if (!target || openingDm) return;
    setOpeningDm(true);
    try {
      if (isSelf) {
        const { room: targetRoom } = await roomsApi.saved();
        await queryClient.invalidateQueries({ queryKey: ["rooms"] });
        openProfile(null);
        router.push(targetRoom.href);
        return;
      }
      const cached = queryClient.getQueryData<{ rooms: RoomInfo[] }>(["rooms"])?.rooms;
      const existingCached = cached?.find((r) => r.kind === "dm" && r.peer?.id === target.id);
      if (existingCached) {
        openProfile(null);
        router.push(existingCached.href);
        return;
      }
      const { room: existing } = await roomsApi.lookupDm({ userId: target.id });
      openProfile(null);
      router.push(existing ? existing.href : `/dm/${target.id}`);
    } catch (err) {
      sileo.error({ title: "Couldn't open chat", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setOpeningDm(false);
    }
  };

  const copyUsername = async () => {
    if (!target) return;
    if (await copyText(`@${target.username}`)) {
      setCopied(true);
      sileo.success({ title: `Copied @${target.username}` });
      window.setTimeout(() => setCopied(false), 1_500);
    }
  };

  const toggleAdmin = async () => {
    if (!target || !memberRecord || acting) return;
    setActing(true);
    try {
      const nextRole = memberRecord.role === "admin" ? "member" : "admin";
      const res = await chatApi.setMemberRole(room.id, target.id, nextRole);
      setMembers(res.members);
      sileo.success({
        title: nextRole === "admin" ? `${target.displayName} is now an admin` : `Removed admin from ${target.displayName}`,
      });
    } catch (err) {
      sileo.error({ title: "Role change failed", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setActing(false);
    }
  };

  const toggleCanAdd = async () => {
    if (!target || !memberRecord || acting) return;
    setActing(true);
    try {
      const nextAllow = !memberRecord.canAddMembers;
      const res = await chatApi.updateMemberPermissions(room.id, target.id, { canAddMembers: nextAllow });
      setMembers(res.members);
      sileo.success({
        title: nextAllow
          ? `${target.displayName} can now add people`
          : `Revoked add-people permission from ${target.displayName}`,
      });
    } catch (err) {
      sileo.error({ title: "Permission update failed", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setActing(false);
    }
  };

  const kickOrBan = async (ban: boolean) => {
    if (!target || acting) return;
    setActing(true);
    try {
      const res = await chatApi.kickMember(room.id, target.id, { ban });
      setMembers(res.members);
      sileo.success({ title: ban ? `Banned ${target.displayName}` : `Removed ${target.displayName} from group` });
      openProfile(null);
    } catch (err) {
      sileo.error({ title: "Action failed", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setActing(false);
    }
  };

  return (
    <RadixDialog.Root open={!!userId} onOpenChange={(open) => !open && openProfile(null)}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-[105] bg-scrim backdrop-blur-[3px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="tg-island fixed left-1/2 top-1/2 z-[106] w-[calc(100vw-2rem)] max-w-[360px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[24px] p-5 outline-none data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out"
        >
          <div className="flex items-center justify-between">
            <RadixDialog.Title className="text-sm font-semibold text-muted">User info</RadixDialog.Title>
            <RadixDialog.Close asChild>
              <IconButton label="Close profile" size="icon-sm" tooltip={false}>
                <X aria-hidden="true" />
              </IconButton>
            </RadixDialog.Close>
          </div>

          {profileQuery.isPending || !target ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              {profileQuery.isError ? (
                <p className="text-sm text-muted">This account is no longer available.</p>
              ) : (
                <Spinner className="size-5 text-accent-text" />
              )}
            </div>
          ) : (
            <div className="mt-2 flex flex-col items-center text-center">
              <button
                type="button"
                disabled={!target.avatarUrl}
                onClick={() =>
                  target.avatarUrl &&
                  useLightbox.getState().open({
                    src: target.avatarUrl,
                    fileName: `${target.username}.webp`,
                    sender: target.displayName,
                  })
                }
                aria-label={target.avatarUrl ? `View ${target.displayName}'s photo` : undefined}
                className={cn("relative rounded-full", target.avatarUrl && "cursor-pointer transition-transform hover:scale-105")}
              >
                <Avatar name={target.displayName} src={target.avatarUrl} className="size-20 text-2xl shadow-md" />
                {target.online && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 right-1 size-4 rounded-full bg-online ring-[3px] ring-surface"
                  />
                )}
              </button>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                <h3 className="text-lg font-semibold tracking-tight text-ink" dir="auto">
                  {target.displayName}
                </h3>
                {memberRecord?.role === "owner" && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-raised px-2 py-0.5 text-[10.5px] font-medium text-warning">
                    <Crown className="size-3" aria-hidden="true" /> Owner
                  </span>
                )}
                {memberRecord?.role === "admin" && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-subtle px-2 py-0.5 text-[10.5px] font-medium text-accent-text">
                    <Shield className="size-3" aria-hidden="true" /> Admin
                  </span>
                )}
              </div>

              <p className={cn("mt-0.5 text-xs", target.online ? "text-accent-text" : "text-subtle")}>
                {target.online ? "online" : `last seen ${formatRelative(target.lastSeenAt)}`}
              </p>

              {/* Details card */}
              <div className="mt-4 w-full space-y-2 rounded-[18px] bg-input-pill p-3 text-left">
                <button
                  type="button"
                  onClick={() => void copyUsername()}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-1.5 py-1 transition-colors hover:bg-raised/70"
                >
                  <span>
                    <span className="block text-[11px] text-subtle">Username</span>
                    <span className="text-sm font-medium text-accent-text">@{target.username}</span>
                  </span>
                  {copied ? (
                    <Check className="size-4 text-online" aria-hidden="true" />
                  ) : (
                    <Copy className="size-4 text-subtle" aria-hidden="true" />
                  )}
                </button>

                {target.bio && (
                  <div className="border-t border-line px-1.5 pt-2">
                    <span className="block text-[11px] text-subtle">Bio</span>
                    <p className="mt-0.5 text-sm leading-relaxed text-ink" dir="auto">
                      {target.bio}
                    </p>
                  </div>
                )}

                {!isSelf && target.sharedGroupsCount > 0 && (
                  <div className="flex items-center gap-2 border-t border-line px-1.5 pt-2 text-xs text-muted">
                    <Users className="size-3.5 text-subtle" aria-hidden="true" />
                    <span>
                      {target.sharedGroupsCount} {target.sharedGroupsCount === 1 ? "group" : "groups"} in common
                    </span>
                  </div>
                )}
              </div>

              {/* Primary CTA: Message user directly */}
              <div className="mt-4 flex w-full gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={openingDm}
                  onClick={() => void startMessage()}
                  className="w-full"
                >
                  {openingDm ? (
                    <Spinner className="size-4" />
                  ) : isSelf ? (
                    <>
                      <Bookmark className="size-4" aria-hidden="true" /> Open Saved Messages
                    </>
                  ) : (
                    <>
                      <MessageSquare className="size-4" aria-hidden="true" /> Send message
                    </>
                  )}
                </Button>
              </div>

              {/* Group moderation controls when Owner/Admin */}
              {(canManageRole || canToggleAddPerm || canKick) && (
                <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-1.5 border-t border-line pt-3">
                  {canManageRole && (
                    <Button type="button" variant="secondary" size="sm" disabled={acting} onClick={() => void toggleAdmin()}>
                      {memberRecord?.role === "admin" ? (
                        <>
                          <ShieldOff className="size-3.5" aria-hidden="true" /> Remove admin
                        </>
                      ) : (
                        <>
                          <Shield className="size-3.5" aria-hidden="true" /> Make admin
                        </>
                      )}
                    </Button>
                  )}
                  {canToggleAddPerm && (
                    <Button type="button" variant="secondary" size="sm" disabled={acting} onClick={() => void toggleCanAdd()}>
                      <UserPlus className="size-3.5" aria-hidden="true" />
                      {memberRecord?.canAddMembers ? "Revoke add people" : "Allow add people"}
                    </Button>
                  )}
                  {canKick && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={acting}
                        onClick={() => void kickOrBan(false)}
                        className="text-danger hover:bg-danger-subtle hover:text-danger"
                      >
                        <UserMinus className="size-3.5" aria-hidden="true" /> Kick
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={acting}
                        onClick={() => void kickOrBan(true)}
                        className="text-danger hover:bg-danger-subtle hover:text-danger"
                      >
                        <Ban className="size-3.5" aria-hidden="true" /> Ban
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
