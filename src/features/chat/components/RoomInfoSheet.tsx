"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  Bookmark,
  Camera,
  Check,
  Copy,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Hash,
  Image as ImageIcon,
  Link2,
  LogOut,
  MessageSquare,
  Mic,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  Shield,
  ShieldOff,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { Dialog, DropdownMenu } from "radix-ui";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { Spinner } from "@/components/ui/Spinner";
import { menuContentClass, menuDangerItemClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { useAuth } from "@/features/auth/store";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { formatFullDateTime, formatRelative, formatTime } from "@/lib/format";
import { SPRING_PANEL, SPRING_PILL, SPRING_SNAPPY, TRANSITION_COLLAPSE } from "@/lib/motion";
import { LIMITS, type BannedMember, type Member, type Message, type RoomInfo } from "@/shared/chat";
import { formatBytes, formatDuration } from "@/shared/files";
import { ApiError, chatApi, downloadUrl, roomsApi, usersApi } from "../api";
import { useMessages } from "../hooks/useMessages";
import { useAudio } from "../stores/audio";
import { useLightbox } from "../stores/lightbox";
import { selectOnlineCount, useRoomUi } from "../stores/room";

type InfoTab = "members" | "media" | "files" | "voice" | "links";

const TAB_ORDER: InfoTab[] = ["members", "media", "files", "voice", "links"];
const URL_REGEX = /\b(?:https?:\/\/|www\.)[^\s<>()]+/gi;

interface SharedLink {
  key: string;
  href: string;
  host: string;
  displayUrl: string;
  sender: string;
  createdAt: string;
}

function extractLinks(messages: Message[]): SharedLink[] {
  const results: SharedLink[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (!message.text) continue;
    const matches = message.text.match(URL_REGEX);
    if (!matches) continue;
    for (let j = 0; j < matches.length; j++) {
      const raw = matches[j].replace(/[.,!?;:)\]]+$/, "");
      const href = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      try {
        const parsed = new URL(href);
        results.push({
          key: `${message.id}-${j}`,
          href: parsed.href,
          host: parsed.hostname.replace(/^www\./i, ""),
          displayUrl: raw.replace(/^https?:\/\//i, ""),
          sender: message.sender.name,
          createdAt: message.createdAt,
        });
      } catch {
        // Ignore malformed URLs
      }
    }
  }
  return results;
}

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function inviteUrl(room: RoomInfo) {
  const target = room.kind === "group" && room.inviteCode ? `/r/${room.inviteCode}` : room.href;
  return new URL(target, window.location.origin).href;
}

function AvatarProgressRing({ progress }: { progress: number }) {
  const r = 28;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" className="pointer-events-none absolute inset-0 size-full -rotate-90">
      <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="3.5" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="white"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.max(0.05, Math.min(1, progress)))}
        className="transition-[stroke-dashoffset] duration-150"
      />
    </svg>
  );
}

function MediaTab({ messages }: { messages: Message[] }) {
  const images = useMemo(
    () => messages.filter((m) => m.attachment?.kind === "image").reverse(),
    [messages],
  );

  if (images.length === 0) {
    return (
      <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 py-10 text-center text-subtle">
        <span className="flex size-11 items-center justify-center rounded-full bg-raised text-muted">
          <ImageIcon className="size-5" aria-hidden="true" />
        </span>
        <p className="text-xs font-medium text-muted">No photos shared yet</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-1.5 p-1">
      {images.map((message) => {
        const attachment = message.attachment!;
        return (
          <motion.button
            key={message.id}
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={() =>
              useLightbox.getState().open({
                src: attachment.url,
                fileName: attachment.fileName,
                caption: message.text || undefined,
                sender: message.sender.name,
                createdAt: message.createdAt,
              })
            }
            aria-label={`Open ${attachment.fileName}`}
            className="relative aspect-square overflow-hidden rounded-[12px] bg-raised"
          >
            <Image
              src={attachment.url}
              alt={attachment.fileName}
              fill
              sizes="100px"
              className="object-cover transition-transform duration-200 hover:scale-105"
            />
          </motion.button>
        );
      })}
    </div>
  );
}

function FilesTab({ messages }: { messages: Message[] }) {
  const files = useMemo(
    () => messages.filter((m) => m.attachment?.kind === "file").reverse(),
    [messages],
  );

  if (files.length === 0) {
    return (
      <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 py-10 text-center text-subtle">
        <span className="flex size-11 items-center justify-center rounded-full bg-raised text-muted">
          <FileText className="size-5" aria-hidden="true" />
        </span>
        <p className="text-xs font-medium text-muted">No files shared yet</p>
      </div>
    );
  }

  return (
    <ul className="space-y-0.5">
      {files.map((message) => {
        const attachment = message.attachment!;
        return (
          <li key={message.id}>
            <a
              href={downloadUrl(attachment.url, attachment.fileName)}
              download={attachment.fileName}
              className="flex items-center gap-3 rounded-[14px] px-2.5 py-2 transition-[background-color,transform] duration-150 hover:bg-raised/85 active:scale-[0.985]"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink">
                <FileText className="size-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13.5px] font-semibold text-ink">{attachment.fileName}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-subtle">{formatTime(message.createdAt)}</span>
                </span>
                <span className="block truncate text-xs tabular-nums text-muted">
                  {attachment.size != null ? formatBytes(attachment.size) : "File"} · {message.sender.name}
                </span>
              </span>
              <Download className="size-4 shrink-0 text-subtle" aria-hidden="true" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function VoiceTab({ messages }: { messages: Message[] }) {
  const activeId = useAudio((state) => state.track?.id);
  const playing = useAudio((state) => state.playing);
  const toggle = useAudio((state) => state.toggle);
  const voices = useMemo(
    () => messages.filter((m) => m.attachment?.kind === "audio").reverse(),
    [messages],
  );

  if (voices.length === 0) {
    return (
      <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 py-10 text-center text-subtle">
        <span className="flex size-11 items-center justify-center rounded-full bg-raised text-muted">
          <Mic className="size-5" aria-hidden="true" />
        </span>
        <p className="text-xs font-medium text-muted">No voice messages yet</p>
      </div>
    );
  }

  return (
    <ul className="space-y-0.5">
      {voices.map((message) => {
        const attachment = message.attachment!;
        const isCurrent = activeId === message.id;
        const isPlaying = isCurrent && playing;
        return (
          <li key={message.id}>
            <button
              type="button"
              onClick={() =>
                toggle({
                  id: message.id,
                  src: attachment.url,
                  title: attachment.fileName || "Voice message",
                  artist: message.sender.name,
                  size: attachment.size,
                  duration: attachment.duration,
                })
              }
              className={cn(
                "flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2 text-left transition-[background-color,transform] duration-150 active:scale-[0.985]",
                isCurrent ? "bg-accent-subtle" : "hover:bg-raised/85",
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={isPlaying ? "pause" : "play"}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={SPRING_SNAPPY}
                    className="flex"
                  >
                    {isPlaying ? (
                      <Pause className="size-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="ml-0.5 size-4 fill-current" aria-hidden="true" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13.5px] font-semibold text-ink" dir="auto">
                    {message.sender.name}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-subtle">{formatTime(message.createdAt)}</span>
                </span>
                <span className={cn("block truncate text-xs tabular-nums", isCurrent ? "text-accent-text" : "text-muted")}>
                  Voice message
                  {attachment.duration
                    ? ` · ${formatDuration(attachment.duration)}`
                    : attachment.size != null
                      ? ` · ${formatBytes(attachment.size)}`
                      : ""}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function LinksTab({ messages }: { messages: Message[] }) {
  const links = useMemo(() => extractLinks(messages), [messages]);

  if (links.length === 0) {
    return (
      <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 py-10 text-center text-subtle">
        <span className="flex size-11 items-center justify-center rounded-full bg-raised text-muted">
          <Globe className="size-5" aria-hidden="true" />
        </span>
        <p className="text-xs font-medium text-muted">No links shared yet</p>
      </div>
    );
  }

  return (
    <ul className="space-y-0.5">
      {links.map((item) => (
        <li key={item.key}>
          <a
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-[14px] px-2.5 py-2 transition-[background-color,transform] duration-150 hover:bg-raised/85 active:scale-[0.985]"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-accent-text">
              <Globe className="size-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[13.5px] font-semibold text-ink">{item.host}</span>
                <span className="shrink-0 text-[11px] tabular-nums text-subtle">{formatTime(item.createdAt)}</span>
              </span>
              <span className="block truncate text-xs text-accent-text">{item.displayUrl}</span>
            </span>
            <ExternalLink className="size-3.5 shrink-0 text-subtle" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function MemberRow({
  room,
  member,
  isYou,
  myRole,
  now,
  onStartDm,
  onRoleChange,
  onKick,
}: {
  room: RoomInfo;
  member: Member;
  isYou: boolean;
  myRole: "owner" | "admin" | "member";
  now: number;
  onStartDm: (userId: string) => void;
  onRoleChange: (member: Member, role: "admin" | "member") => void;
  onKick: (member: Member, ban: boolean) => void;
}) {
  const isGroup = room.kind === "group";
  const canManageRole = isGroup && myRole === "owner" && !isYou && member.role !== "owner";
  const canKick =
    isGroup &&
    !isYou &&
    member.role !== "owner" &&
    (myRole === "owner" || (myRole === "admin" && member.role === "member"));
  const showMenu = !isYou && (canManageRole || canKick || room.kind !== "dm");

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={SPRING_SNAPPY}
      className="group flex items-center gap-2.5 rounded-[14px] px-2 py-2 transition-colors duration-150 hover:bg-raised/80"
    >
      <button
        type="button"
        onClick={() => useRoomUi.getState().openProfile(member.id)}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <span className="relative shrink-0">
          <Avatar name={member.name} src={member.avatarUrl} className={cn("size-10", !member.online && "opacity-65")} />
          {member.online && (
            <span
              aria-hidden="true"
              className="absolute bottom-0 right-0 size-3 rounded-full bg-online ring-2 ring-input-pill"
            />
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13.5px] font-semibold text-ink" dir="auto">
              {member.name}
            </span>
            {isYou && (
              <span className="shrink-0 rounded-full bg-accent-subtle px-1.5 py-0.5 text-[10px] font-semibold text-accent-text">
                You
              </span>
            )}
            {member.role === "owner" && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-raised px-1.5 py-0.5 text-[10px] font-medium text-warning">
                <Crown className="size-2.5" aria-hidden="true" /> Owner
              </span>
            )}
            {member.role === "admin" && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent-subtle px-1.5 py-0.5 text-[10px] font-medium text-accent-text">
                <Shield className="size-2.5" aria-hidden="true" /> Admin
              </span>
            )}
          </span>
          <span
            className={cn("block truncate text-xs", member.online ? "text-accent-text" : "text-subtle")}
            title={formatFullDateTime(member.lastSeenAt)}
          >
            @{member.username} · {member.online ? "online" : `last seen ${formatRelative(member.lastSeenAt, now)}`}
          </span>
        </span>
      </button>

      {showMenu && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              aria-label={`Manage ${member.name}`}
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-surface hover:text-ink data-[state=open]:bg-surface data-[state=open]:text-ink"
            >
              <MoreVertical className="size-4" aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className={cn(menuContentClass, "w-48")} align="end" sideOffset={4}>
              {room.kind !== "dm" && (
                <DropdownMenu.Item className={menuItemClass} onSelect={() => onStartDm(member.id)}>
                  <MessageSquare aria-hidden="true" /> Send message
                </DropdownMenu.Item>
              )}
              {canManageRole && (
                <DropdownMenu.Item
                  className={menuItemClass}
                  onSelect={() => onRoleChange(member, member.role === "admin" ? "member" : "admin")}
                >
                  {member.role === "admin" ? (
                    <>
                      <ShieldOff aria-hidden="true" /> Remove admin
                    </>
                  ) : (
                    <>
                      <Shield aria-hidden="true" /> Make admin
                    </>
                  )}
                </DropdownMenu.Item>
              )}
              {canKick && (
                <>
                  <DropdownMenu.Separator className={menuSeparatorClass} />
                  <DropdownMenu.Item
                    className={cn(menuItemClass, menuDangerItemClass)}
                    onSelect={() => onKick(member, false)}
                  >
                    <UserMinus aria-hidden="true" /> Kick from group
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className={cn(menuItemClass, menuDangerItemClass)}
                    onSelect={() => onKick(member, true)}
                  >
                    <Ban aria-hidden="true" /> Ban from group
                  </DropdownMenu.Item>
                </>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </motion.li>
  );
}

function MemberList({
  room,
  banned,
  onBannedChange,
}: {
  room: RoomInfo;
  banned: BannedMember[];
  onBannedChange: (next: BannedMember[]) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const members = useRoomUi((state) => state.members);
  const setMembers = useRoomUi((state) => state.setMembers);
  const { user } = useAuth();
  const now = useNow();

  const myRole = room.myRole ?? "member";
  const online = members.filter((member) => member.online);
  const offline = members.filter((member) => !member.online);

  const groups = [
    { label: "Online", items: online },
    { label: "Offline", items: offline },
  ].filter((group) => group.items.length > 0);

  const startDm = async (targetUserId: string) => {
    try {
      const { room: dm } = await roomsApi.dm({ userId: targetUserId });
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      router.push(dm.href);
    } catch (err) {
      sileo.error({ title: "Couldn't open chat", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  const changeRole = async (member: Member, role: "admin" | "member") => {
    try {
      const res = await chatApi.setMemberRole(room.id, member.id, role);
      setMembers(res.members);
      sileo.success({
        title: role === "admin" ? `${member.name} is now an admin` : `Removed admin from ${member.name}`,
      });
    } catch (err) {
      sileo.error({ title: "Role change failed", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  const kick = async (member: Member, ban: boolean) => {
    try {
      const res = await chatApi.kickMember(room.id, member.id, { ban });
      setMembers(res.members);
      onBannedChange(res.banned);
      sileo.success({ title: ban ? `Banned ${member.name}` : `Removed ${member.name} from group` });
    } catch (err) {
      sileo.error({ title: "Action failed", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  const unban = async (target: BannedMember) => {
    try {
      const res = await chatApi.unbanMember(room.id, target.id);
      onBannedChange(res.banned);
      sileo.success({ title: `Unbanned ${target.name}` });
    } catch (err) {
      sileo.error({ title: "Couldn't unban", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  return (
    <div>
      {members.length === 0 && <p className="py-10 text-center text-xs text-subtle">Loading members…</p>}
      {groups.map((group, index) => (
        <div key={group.label} className={cn(index > 0 && "mt-2")}>
          <p className="px-2.5 pb-1 pt-1 text-[11px] font-medium tabular-nums text-subtle">
            {group.label} · {group.items.length}
          </p>
          <ul className="space-y-0.5">
            <AnimatePresence initial={false}>
              {group.items.map((member) => (
                <MemberRow
                  key={member.id}
                  room={room}
                  member={member}
                  isYou={member.id === user?.id}
                  myRole={myRole}
                  now={now}
                  onStartDm={(id) => void startDm(id)}
                  onRoleChange={(m, r) => void changeRole(m, r)}
                  onKick={(m, b) => void kick(m, b)}
                />
              ))}
            </AnimatePresence>
          </ul>
        </div>
      ))}

      {room.kind === "group" && banned.length > 0 && (
        <div className="mt-3 border-t border-line pt-2">
          <p className="px-2.5 pb-1 text-[11px] font-medium tabular-nums text-danger">
            Banned · {banned.length}
          </p>
          <ul className="space-y-0.5">
            {banned.map((item) => (
              <li key={item.id} className="flex items-center gap-2.5 rounded-[14px] px-2 py-1.5">
                <Avatar name={item.name} src={item.avatarUrl} className="size-9 opacity-60" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-ink">{item.name}</span>
                  <span className="block truncate text-[11px] text-subtle">@{item.username}</span>
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => void unban(item)}>
                  Unban
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const tabSlideVariants = {
  enter: (direction: number) => ({ x: direction >= 0 ? 22 : -22, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction >= 0 ? -22 : 22, opacity: 0 }),
};

function RoomInfoBody({ room, onClose }: { room: RoomInfo; onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isSaved = room.kind === "saved";
  const isGroup = room.kind === "group";
  const isAdmin = isGroup && (room.myRole === "owner" || room.myRole === "admin");
  const isOwner = isGroup && room.myRole === "owner";

  const [{ tab, direction }, setTabState] = useState<{ tab: InfoTab; direction: number }>({
    tab: isSaved ? "media" : "members",
    direction: 1,
  });
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [activeTray, setActiveTray] = useState<"none" | "qr" | "edit" | "add">("none");
  const [confirmAction, setConfirmAction] = useState<"leave" | "delete" | null>(null);

  // Edit group state
  const [editTitle, setEditTitle] = useState(room.title);
  const [editDesc, setEditDesc] = useState(room.description ?? "");
  const [savingGroup, setSavingGroup] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState<number | null>(null);
  const groupFileRef = useRef<HTMLInputElement>(null);

  // Add member search state
  const [addQuery, setAddQuery] = useState("");
  const [addingUserId, setAddingUserId] = useState<string | null>(null);

  const online = useRoomUi(selectOnlineCount);
  const members = useRoomUi((state) => state.members);
  const setMembers = useRoomUi((state) => state.setMembers);
  const setRoomInfo = useRoomUi((state) => state.setRoomInfo);
  const total = members.length;
  const { messages } = useMessages(room.id);

  // Fetch banned list for owners/admins
  const [banned, setBanned] = useState<BannedMember[]>([]);
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void chatApi
      .members(room.id)
      .then((res) => {
        if (!cancelled) setBanned(res.banned);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [room.id, isAdmin]);

  const userSearch = useQuery({
    queryKey: ["users", "add-member", addQuery],
    queryFn: () => usersApi.search(addQuery),
    enabled: activeTray === "add" && isAdmin,
    staleTime: 10_000,
  });

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const toggleTray = (target: "qr" | "edit" | "add") => {
    if (activeTray === target) {
      setActiveTray("none");
      return;
    }
    if (target === "edit") {
      setEditTitle(room.title);
      setEditDesc(room.description ?? "");
    }
    setActiveTray(target);
  };

  const selectTab = (next: InfoTab) => {
    if (next === tab) return;
    const dir = TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(tab) ? 1 : -1;
    setTabState({ tab: next, direction: dir });
  };

  const copy = async (what: "code" | "link") => {
    const text = what === "code" ? (room.inviteCode ?? room.id) : inviteUrl(room);
    const ok = await copyText(text);
    if (!ok) {
      sileo.error({ title: "Couldn't access the clipboard" });
      return;
    }
    setCopied(what);
    sileo.success({ title: what === "code" ? "Invite code copied" : "Invite link copied" });
    window.setTimeout(() => setCopied(null), 1_600);
  };

  const share = async () => {
    try {
      await navigator.share({
        title: room.title,
        text: isGroup && room.inviteCode ? `Join "${room.title}" on Gosip (${room.inviteCode})` : `Join ${room.title}`,
        url: inviteUrl(room),
      });
    } catch {
      // dismissed
    }
  };

  const saveGroupSettings = async (event: FormEvent) => {
    event.preventDefault();
    if (savingGroup || !editTitle.trim()) return;
    setSavingGroup(true);
    try {
      const { room: updated } = await roomsApi.update(room.id, {
        title: editTitle.trim(),
        description: editDesc.trim(),
      });
      setRoomInfo(updated);
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({ title: "Group updated" });
      setActiveTray("none");
    } catch (err) {
      sileo.error({ title: "Couldn't save group", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setSavingGroup(false);
    }
  };

  const uploadGroupPhoto = async (file: File) => {
    setAvatarProgress(0.05);
    try {
      const { promise } = roomsApi.uploadAvatar(room.id, file, ({ fraction }) => setAvatarProgress(fraction));
      const { room: updated } = await promise;
      setRoomInfo(updated);
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({ title: "Group photo updated" });
    } catch (err) {
      sileo.error({ title: "Photo upload failed", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setAvatarProgress(null);
    }
  };

  const removeGroupPhoto = async () => {
    try {
      const { room: updated } = await roomsApi.removeAvatar(room.id);
      setRoomInfo(updated);
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({ title: "Group photo removed" });
    } catch (err) {
      sileo.error({ title: "Couldn't remove photo", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  const resetInvite = async () => {
    try {
      const { room: updated } = await roomsApi.update(room.id, { resetInviteCode: true });
      setRoomInfo(updated);
      sileo.success({ title: "Invite link reset", description: `New code: ${updated.inviteCode}` });
    } catch (err) {
      sileo.error({ title: "Couldn't reset invite", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  const addMember = async (userId: string, name: string) => {
    if (addingUserId) return;
    setAddingUserId(userId);
    try {
      const res = await chatApi.addMember(room.id, { userId });
      setMembers(res.members);
      setBanned((prev) => prev.filter((b) => b.id !== userId));
      sileo.success({ title: `Added ${name}` });
    } catch (err) {
      sileo.error({ title: "Couldn't add member", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setAddingUserId(null);
    }
  };

  const confirmLeaveOrDelete = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (!action) return;
    try {
      if (action === "leave") {
        await roomsApi.leave(room.id);
        await queryClient.invalidateQueries({ queryKey: ["rooms"] });
        sileo.success({ title: `Left "${room.title}"` });
        onClose();
        router.replace("/chat");
      } else {
        await roomsApi.remove(room.id);
        await queryClient.invalidateQueries({ queryKey: ["rooms"] });
        if (isSaved) {
          void queryClient.invalidateQueries({ queryKey: ["messages", room.id] });
          sileo.success({ title: "Saved Messages cleared and disk space freed" });
        } else {
          sileo.success({ title: `"${room.title}" deleted and storage freed` });
          onClose();
          router.replace("/chat");
        }
      }
    } catch (err) {
      sileo.error({ title: "Action failed", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  const subtitle = isSaved
    ? "Personal cloud storage"
    : room.kind === "dm" && room.peer
      ? `@${room.peer.username} · ${room.peer.online ? "online" : `last seen ${formatRelative(room.peer.lastSeenAt)}`}`
      : total > 0
        ? `${total} ${total === 1 ? "member" : "members"}${online > 0 ? `, ${online} online` : ""}`
        : room.kind === "lounge"
          ? "Public lounge"
          : "Group";

  const tabs: { id: InfoTab; label: string }[] = isSaved
    ? [
        { id: "media", label: "Media" },
        { id: "files", label: "Files" },
        { id: "voice", label: "Voice" },
        { id: "links", label: "Links" },
      ]
    : [
        { id: "members", label: "Members" },
        { id: "media", label: "Media" },
        { id: "files", label: "Files" },
        { id: "voice", label: "Voice" },
        { id: "links", label: "Links" },
      ];

  const memberIdSet = new Set(members.map((m) => m.id));
  const addCandidates = (userSearch.data?.users ?? []).filter((u) => !memberIdSet.has(u.id));

  return (
    <div className="flex h-full flex-col">
      {/* Telegram Second Menu Header */}
      <header className="flex h-[56px] shrink-0 items-center gap-1.5 px-2.5">
        <IconButton label="Close room info" size="icon-sm" tooltip={false} onClick={onClose} className="text-ink">
          <ArrowLeft aria-hidden="true" />
        </IconButton>

        {room.kind === "saved" ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white">
            <Bookmark className="size-4 fill-current" aria-hidden="true" />
          </span>
        ) : room.kind === "lounge" ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white">
            <Hash className="size-4" aria-hidden="true" />
          </span>
        ) : (
          <Avatar name={room.title} src={room.avatarUrl} className="size-8 text-[11px]" />
        )}

        <div className="min-w-0 flex-1 pl-0.5">
          <h2 className="truncate text-[14.5px] font-semibold leading-tight tracking-tight text-ink" dir="auto">
            {room.title}
          </h2>
          <p className="truncate text-[11.5px] leading-tight text-subtle">{subtitle}</p>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {isAdmin && (
            <>
              <IconButton
                label="Add member"
                size="icon-sm"
                tooltipSide="bottom"
                aria-pressed={activeTray === "add"}
                onClick={() => toggleTray("add")}
                className={cn(activeTray === "add" && "bg-accent-subtle text-accent-text")}
              >
                <UserPlus aria-hidden="true" />
              </IconButton>
              <IconButton
                label="Edit group"
                size="icon-sm"
                tooltipSide="bottom"
                aria-pressed={activeTray === "edit"}
                onClick={() => toggleTray("edit")}
                className={cn(activeTray === "edit" && "bg-accent-subtle text-accent-text")}
              >
                <Pencil aria-hidden="true" />
              </IconButton>
            </>
          )}

          {(isGroup || room.kind === "lounge") && (
            <>
              <IconButton
                label={copied === "link" ? "Invite link copied" : "Copy invite link"}
                size="icon-sm"
                tooltipSide="bottom"
                onClick={() => void copy("link")}
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={copied === "link" ? "check" : "link"}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={SPRING_SNAPPY}
                    className="flex"
                  >
                    {copied === "link" ? (
                      <Check className="text-online" aria-hidden="true" />
                    ) : (
                      <Link2 aria-hidden="true" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </IconButton>
              <IconButton
                label={activeTray === "qr" ? "Hide QR code" : "Show QR code"}
                size="icon-sm"
                tooltipSide="bottom"
                aria-pressed={activeTray === "qr"}
                onClick={() => toggleTray("qr")}
                className={cn(activeTray === "qr" && "bg-accent-subtle text-accent-text")}
              >
                <QrCode aria-hidden="true" />
              </IconButton>
            </>
          )}

          {canShare && isGroup && (
            <IconButton label="Share group" size="icon-sm" tooltipSide="bottom" onClick={() => void share()}>
              <Share2 aria-hidden="true" />
            </IconButton>
          )}
        </div>
      </header>

      {/* Optional Group description / DM bio */}
      {room.description && activeTray === "none" && (
        <p className="shrink-0 truncate px-3.5 pb-1.5 text-xs text-muted" dir="auto" title={room.description}>
          {room.description}
        </p>
      )}

      {/* Expandable Trays (Edit Group / Add Member / QR & Invite Code) */}
      <AnimatePresence initial={false}>
        {activeTray === "edit" && isAdmin && (
          <motion.div
            key="edit-tray"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={TRANSITION_COLLAPSE}
            className="shrink-0 overflow-hidden px-2.5"
          >
            <form onSubmit={saveGroupSettings} className="mb-2 space-y-2.5 rounded-[18px] bg-input-pill p-3">
              <div className="flex items-center gap-3">
                <input
                  ref={groupFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadGroupPhoto(file);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => groupFileRef.current?.click()}
                  disabled={avatarProgress !== null}
                  aria-label="Upload group photo"
                  className="group relative flex size-14 shrink-0 items-center justify-center rounded-full"
                >
                  <Avatar name={room.title} src={room.avatarUrl} className="size-14 text-base" />
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="size-4" aria-hidden="true" />
                  </span>
                  {avatarProgress !== null && (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 text-[11px] font-semibold tabular-nums text-white">
                      <AvatarProgressRing progress={avatarProgress} />
                      {Math.round(avatarProgress * 100)}%
                    </span>
                  )}
                </button>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={avatarProgress !== null}
                      onClick={() => groupFileRef.current?.click()}
                    >
                      <Camera className="size-3" aria-hidden="true" /> Photo
                    </Button>
                    {room.avatarUrl && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => void removeGroupPhoto()}>
                        Remove
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-subtle">JPG, PNG, WebP · up to 5 MB</p>
                </div>
              </div>

              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                maxLength={LIMITS.maxRoomTitleLength}
                dir="auto"
                required
                placeholder="Group name"
                className="h-9 w-full rounded-full bg-surface px-3.5 text-xs text-ink outline-none ring-1 ring-inset ring-line focus:ring-accent"
              />
              <input
                type="text"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                maxLength={LIMITS.maxRoomDescriptionLength}
                dir="auto"
                placeholder="Description (optional)"
                className="h-9 w-full rounded-full bg-surface px-3.5 text-xs text-ink outline-none ring-1 ring-inset ring-line focus:ring-accent"
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void resetInvite()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-muted transition-colors hover:text-accent-text"
                >
                  <RefreshCw className="size-3" aria-hidden="true" /> Reset invite link
                </button>
                <div className="flex items-center gap-1.5">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setActiveTray("none")}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={savingGroup || !editTitle.trim()}>
                    {savingGroup ? <Spinner className="size-3.5" /> : "Save"}
                  </Button>
                </div>
              </div>
            </form>
          </motion.div>
        )}

        {activeTray === "add" && isAdmin && (
          <motion.div
            key="add-tray"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={TRANSITION_COLLAPSE}
            className="shrink-0 overflow-hidden px-2.5"
          >
            <div className="mb-2 space-y-2 rounded-[18px] bg-input-pill p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted">Add people to group</span>
                <button
                  type="button"
                  onClick={() => setActiveTray("none")}
                  aria-label="Close add members"
                  className="text-subtle hover:text-ink"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 size-3.5 text-subtle" aria-hidden="true" />
                <input
                  type="search"
                  value={addQuery}
                  onChange={(e) => setAddQuery(e.target.value)}
                  placeholder="Search @username or name…"
                  className="h-9 w-full rounded-full bg-surface pl-8 pr-3 text-xs text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-accent"
                />
              </div>
              <ul className="max-h-36 space-y-0.5 overflow-y-auto">
                {userSearch.isPending ? (
                  <li className="flex justify-center py-4">
                    <Spinner className="size-3.5 text-muted" />
                  </li>
                ) : addCandidates.length === 0 ? (
                  <li className="py-3 text-center text-[11px] text-subtle">No matching users to add.</li>
                ) : (
                  addCandidates.map((u) => (
                    <li key={u.id}>
                      <button
                        type="button"
                        disabled={addingUserId !== null}
                        onClick={() => void addMember(u.id, u.displayName)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-raised/85"
                      >
                        <Avatar name={u.displayName} src={u.avatarUrl} className="size-8 text-[10px]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-ink">{u.displayName}</span>
                          <span className="block truncate text-[11px] text-subtle">@{u.username}</span>
                        </span>
                        {addingUserId === u.id ? (
                          <Spinner className="size-3.5 text-accent-text" />
                        ) : (
                          <UserPlus className="size-3.5 text-accent-text" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </motion.div>
        )}

        {activeTray === "qr" && (
          <motion.div
            key="qr-tray"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={TRANSITION_COLLAPSE}
            className="shrink-0 overflow-hidden px-2.5"
          >
            <div className="mb-2 flex flex-col items-center gap-2.5 rounded-[18px] bg-input-pill p-3.5">
              <div className="rounded-xl bg-white p-2.5 shadow-sm">
                <QRCodeSVG value={inviteUrl(room)} size={142} level="M" marginSize={0} />
              </div>
              {isGroup && room.inviteCode && (
                <button
                  type="button"
                  onClick={() => void copy("code")}
                  className="flex w-full items-center justify-between gap-2 rounded-full bg-surface px-3.5 py-1.5 text-xs ring-1 ring-inset ring-line hover:ring-accent"
                >
                  <span className="font-mono font-semibold tracking-wider text-ink" translate="no">
                    {room.inviteCode}
                  </span>
                  {copied === "code" ? (
                    <Check className="size-3.5 text-online" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5 text-subtle" aria-hidden="true" />
                  )}
                </button>
              )}
              <p className="text-[11px] text-subtle">Scan or share the code to join</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Telegram Second Menu Segmented Tab Bar */}
      <div className="shrink-0 px-2.5 pt-0.5">
        <div
          className="flex items-center gap-0.5 rounded-[16px] bg-raised/55 p-1"
          role="tablist"
          aria-label="Room sections"
        >
          {tabs.map((item) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectTab(item.id)}
                className={cn(
                  "relative flex h-8 flex-1 items-center justify-center rounded-[12px] px-1.5 text-[12.5px] font-medium transition-colors duration-150",
                  selected ? "text-accent-text" : "text-muted hover:text-ink",
                )}
              >
                {selected && (
                  <motion.span
                    layoutId="room-info-tab-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-[12px] bg-accent-subtle"
                  />
                )}
                <span className="relative z-[1] truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-Height Inset Darker Rounded Card (#181818) */}
      <div className="mx-2.5 mb-2 mt-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] bg-input-pill">
        <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-1.5">
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <motion.div
              key={tab}
              custom={direction}
              variants={tabSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SPRING_PANEL}
              className="min-h-full"
            >
              {tab === "members" && !isSaved && (
                <MemberList room={room} banned={banned} onBannedChange={setBanned} />
              )}
              {tab === "media" && <MediaTab messages={messages} />}
              {tab === "files" && <FilesTab messages={messages} />}
              {tab === "voice" && <VoiceTab messages={messages} />}
              {tab === "links" && <LinksTab messages={messages} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Compact Room Management Footer (Leave / Delete / Clear) */}
      {room.kind !== "lounge" && (
        <div className="flex shrink-0 items-center justify-between gap-2 px-2.5 pb-2.5 pb-safe sm:pb-2.5">
          {isGroup && (
            <button
              type="button"
              onClick={() => setConfirmAction("leave")}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-raised/70 px-3 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <LogOut className="size-3.5" aria-hidden="true" /> Leave group
            </button>
          )}
          {(isOwner || room.kind === "dm" || isSaved) && (
            <button
              type="button"
              onClick={() => setConfirmAction("delete")}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-danger-subtle px-3 text-xs font-medium text-danger transition-colors hover:bg-danger/20"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              {isSaved ? "Clear saved" : isGroup ? "Delete group" : "Delete chat"}
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={
          confirmAction === "leave"
            ? `Leave "${room.title}"?`
            : isSaved
              ? "Clear Saved Messages?"
              : isGroup
                ? `Delete "${room.title}" permanently?`
                : `Delete chat with ${room.title}?`
        }
        description={
          confirmAction === "leave"
            ? "You'll be removed from the group. If you're the last member, the group and its files will be deleted."
            : "All messages, media, and uploaded files in this chat will be permanently deleted from the database and disk to free storage."
        }
        confirmLabel={confirmAction === "leave" ? "Leave" : isSaved ? "Clear all" : "Delete permanently"}
        destructive
        onConfirm={() => void confirmLeaveOrDelete()}
      />
    </div>
  );
}

export function RoomInfoSheet({ room }: { room: RoomInfo }) {
  const open = useRoomUi((state) => state.infoOpen);
  const setOpen = useRoomUi((state) => state.setInfoOpen);
  const isWide = useMediaQuery("(min-width: 1280px)", false);

  if (isWide) {
    return (
      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            initial={{ width: 0, opacity: 0, x: 24 }}
            animate={{ width: 356, opacity: 1, x: 0 }}
            exit={{ width: 0, opacity: 0, x: 24 }}
            transition={SPRING_PANEL}
            aria-label="Room info"
            className="relative z-[1] hidden h-full shrink-0 overflow-hidden p-2.5 pl-0 xl:block"
          >
            <div className="tg-island h-full w-[346px] overflow-hidden rounded-[22px]">
              <RoomInfoBody room={room} onClose={() => setOpen(false)} />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-scrim backdrop-blur-[3px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            "tg-island fixed z-[101] flex flex-col overflow-hidden overscroll-contain outline-none",
            "inset-x-0 bottom-0 h-[86dvh] rounded-t-[24px] data-[state=open]:animate-sheet-in data-[state=closed]:animate-sheet-out",
            "sm:inset-y-2.5 sm:left-auto sm:right-2.5 sm:h-auto sm:w-[356px] sm:rounded-[22px] sm:data-[state=open]:animate-panel-in sm:data-[state=closed]:animate-panel-out",
          )}
        >
          <Dialog.Title className="sr-only">{room.title} info</Dialog.Title>
          <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-line-strong sm:hidden" />
          <div className="flex min-h-0 flex-1 flex-col">
            <RoomInfoBody room={room} onClose={() => setOpen(false)} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
