"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  AtSign,
  Bell,
  BellOff,
  Bookmark,
  Clock,
  Download,
  Hash,
  Home,
  Image as ImageIcon,
  Lock,
  LogOut,
  Menu,
  MessageSquarePlus,
  Monitor,
  MonitorPlay,
  Moon,
  Pencil,
  Search,
  Settings,
  Shield,
  Sun,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ContextMenu, Dialog, DropdownMenu } from "radix-ui";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { Spinner } from "@/components/ui/Spinner";
import { Tip } from "@/components/ui/Tip";
import { menuContentClass, menuDangerItemClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { SettingsDialog, type SettingsTab } from "@/features/auth/SettingsDialog";
import { useAuth } from "@/features/auth/store";
import { useInstallPrompt } from "@/features/pwa/store";
import { CreateRoomDialog } from "@/features/rooms/CreateRoomDialog";
import { NewDmDialog } from "@/features/rooms/NewDmDialog";
import { RoomPasswordDialog } from "@/features/rooms/RoomPasswordGate";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { SPRING_PILL, SPRING_SNAPPY } from "@/lib/motion";
import { useTheme, type ThemePreference } from "@/lib/theme";
import {
  normalizeRoomCode,
  type LastMessagePreview,
  type RoomInfo,
  type RoomJoinPreview,
  type UserPublic,
} from "@/shared/chat";
import { ApiError, authApi, extractPasswordPreview, roomsApi, usersApi } from "../api";
import { messageOptions } from "../hooks/useMessages";
import { messagesKey, patchRoomInCache } from "../cache";
import { useLightbox } from "../stores/lightbox";
import { useRoomUi } from "../stores/room";
import { useWorkspace } from "../stores/workspace";
import {Pin as ConversationPin} from "lucide-react"

type FolderTab = "all" | "direct" | "groups";

const FOLDER_ORDER: FolderTab[] = ["all", "direct", "groups"];

const folderCarouselVariants = {
  enter: (direction: number) => ({ x: direction >= 0 ? "100%" : "-100%", opacity: 0.65 }),
  center: { x: "0%", opacity: 1 },
  exit: (direction: number) => ({ x: direction >= 0 ? "-100%" : "100%", opacity: 0.65 }),
};

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "Auto", icon: Monitor },
  { value: "light", label: "Day", icon: Sun },
  { value: "dark", label: "Night", icon: Moon },
];

function formatPreview(room: RoomInfo): string {
  const last: LastMessagePreview | null | undefined = room.lastMessage;
  if (!last) {
    if (room.kind === "saved") return "Notes, links, and files";
    if (room.kind === "lounge") return "Public community lounge";
    if (room.kind === "dm") return room.peer ? `@${room.peer.username}` : "Direct message";
    return room.description || `${room.memberCount ?? 1} members`;
  }
  const mediaLabel = last.voice
    ? "Voice message"
    : last.attachmentKind === "image"
      ? "Photo"
      : last.attachmentKind === "video"
        ? "Video"
        : last.attachmentKind === "audio"
          ? "Audio"
          : last.attachmentKind === "file"
            ? "File"
            : "";

  const body = last.text ? (mediaLabel ? `${mediaLabel} · ${last.text}` : last.text) : mediaLabel;
  if (room.kind === "group" || room.kind === "lounge") {
    return `${last.senderName}: ${body}`;
  }
  return body;
}

function RoomAvatar({ room, active }: { room: RoomInfo; active: boolean }) {
  if (room.kind === "saved") {
    return (
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full",
          active ? "bg-white/20 text-white" : "bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white",
        )}
      >
        <Bookmark className="size-5 fill-current" aria-hidden="true" />
      </span>
    );
  }
  if (room.kind === "lounge") {
    return (
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full",
          active ? "bg-white/20 text-white" : "bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white",
        )}
      >
        <Hash className="size-5" aria-hidden="true" />
      </span>
    );
  }
  if (room.kind === "dm") {
    return (
      <span className="relative shrink-0">
        <Avatar name={room.title} src={room.avatarUrl} className="size-11" />
        {room.peer?.online && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute bottom-0 right-0 size-3 rounded-full bg-online ring-2",
              active ? "ring-accent" : "ring-surface",
            )}
          />
        )}
      </span>
    );
  }
  return (
    <Avatar
      name={room.title}
      src={room.avatarUrl}
      className={cn("size-11", active && !room.avatarUrl && "!bg-white/20 !bg-none")}
    />
  );
}

function SidebarRoomItem({
  room,
  active,
  pillLayoutId,
  onClose,
}: {
  room: RoomInfo;
  active: boolean;
  pillLayoutId: string;
  onClose?: () => void;
}) {
  const queryClient = useQueryClient();
  const router=useRouter()
  const warmRoom=()=>{
    if(active||room.isDraft)return
    router.prefetch(room.href)
    const queryKey=messagesKey(room.id)
    if(!queryClient.getQueryData(queryKey)){
      void queryClient.prefetchInfiniteQuery(messageOptions(room.id))
    }
  }
  const unread = active ? 0 : (room.unreadCount ?? 0);
  const canMute = room.kind !== "saved" && !room.isDraft;
  const hasContextMenu = !room.isDraft && (canMute || room.kind === "saved");

  const applyMute = async (muted: boolean, durationMinutes?: number | null, label?: string) => {
    const optimisticUntil = !muted
      ? null
      : durationMinutes
        ? new Date(Date.now() + durationMinutes * 60_000).toISOString()
        : "9999-12-31T00:00:00.000Z";
    patchRoomInCache(queryClient, room.id, (r) => ({ ...r, muted, mutedUntil: optimisticUntil }));
    if (useRoomUi.getState().roomInfo?.id === room.id) {
      useRoomUi.getState().setRoomInfo({
        ...useRoomUi.getState().roomInfo!,
        muted,
        mutedUntil: optimisticUntil,
      });
    }
    try {
      await roomsApi.setMute(room.id, muted, durationMinutes ?? null);
      sileo.success({
        title: muted ? `Muted "${room.title}"${label ? ` (${label})` : ""}` : `Unmuted "${room.title}"`,
      });
    } catch (err) {
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.error({
        title: "Couldn't update mute setting",
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const row = (
    <Link
      href={room.href}
      scroll={false}
      onPointerEnter={warmRoom}
      onFocus={warmRoom}
      onPointerDown={warmRoom}
      onClick={(event) => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
          useWorkspace.getState().selectOptimisticRoom(room);
        }
        onClose?.();
      }}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-3 rounded-[14px] px-2.5 py-2 transition-[color,background-color,transform] duration-150 active:scale-[0.985]",
        active ? "text-accent-ink" : "text-ink hover:bg-raised",
      )}
    >
      {active && (
        <motion.span
          layoutId={pillLayoutId}
          transition={SPRING_PILL}
          className="pointer-events-none absolute inset-0 rounded-[14px] bg-accent shadow-sm"
        />
      )}
      <span className="relative z-[1] flex shrink-0">
        <RoomAvatar room={room} active={active} />
      </span>
      <span className="relative z-[1] min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate text-[14.5px] font-semibold" dir="auto">
              {room.title}
            </span>
            {room.pinnedAt&&<ConversationPin size={13} aria-label="Pinned"/>}
            {room.kind === "group" && room.hasPassword && (
              <Lock
                className={cn("size-3 shrink-0", active ? "text-white/75" : "text-subtle")}
                aria-label="Password protected"
              />
            )}
            {room.muted && (
              <BellOff
                className={cn("size-3 shrink-0", active ? "text-white/75" : "text-subtle")}
                aria-label="Muted"
              />
            )}
          </span>
          {room.lastMessage?.createdAt && (
            <span
              className={cn(
                "shrink-0 text-[11px] tabular-nums",
                active ? "text-white/80" : unread > 0 && !room.muted ? "font-medium text-accent-text" : "text-subtle",
              )}
            >
              {formatTime(room.lastMessage.createdAt)}
            </span>
          )}
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2">
          <span
            className={cn("min-w-0 flex-1 truncate text-[13px]", active ? "text-white/85" : "text-muted")}
            dir="auto"
          >
            <EmojiText text={formatPreview(room)} emojiSize={15} />
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {!active && (room.unreadMentionIds?.length ?? 0) > 0 && (
              <span
                aria-label={`${room.unreadMentionIds!.length} unread mentions`}
                className="inline-flex size-[19px] shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink"
              >
                <AtSign className="size-3" aria-hidden="true" />
              </span>
            )}
            {unread > 0 && (
              <span
                aria-label={`${unread} unread messages`}
                className={cn(
                  "inline-flex h-[19px] min-w-[19px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums leading-none",
                  room.muted ? "bg-raised text-muted ring-1 ring-inset ring-line" : "bg-accent text-accent-ink",
                )}
              >
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </span>
        </span>
      </span>
    </Link>
  );

  if (!hasContextMenu) {
    return (
      <motion.li
        layout="position"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={SPRING_SNAPPY}
      >
        {row}
      </motion.li>
    );
  }

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={SPRING_SNAPPY}
    >
      <ContextMenu.Root>
        <ContextMenu.Trigger asChild>{row}</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content className={cn(menuContentClass, "w-52")} collisionPadding={12}>
            <ContextMenu.Label className="truncate px-2.5 pb-1 pt-1 text-[11px] font-medium text-subtle">
              {room.title}
            </ContextMenu.Label>
            <ContextMenu.Item className={menuItemClass} onSelect={async()=>{const res=await fetch("/api/history",{method:"POST",body:JSON.stringify({room:room.id,pinned:!room.pinnedAt})});if(!res.ok){sileo.error({title:"Could not change pin"});return}await queryClient.invalidateQueries({queryKey:["rooms"]})}}><ConversationPin size={16}/>{room.pinnedAt?"Unpin conversation":"Pin conversation"}</ContextMenu.Item>
            {canMute &&
              (room.muted ? (
                <ContextMenu.Item className={menuItemClass} onSelect={() => void applyMute(false)}>
                  <Bell aria-hidden="true" /> Unmute notifications
                </ContextMenu.Item>
              ) : (
                <>
                  <ContextMenu.Item className={menuItemClass} onSelect={() => void applyMute(true, 60, "1 hour")}>
                    <Clock aria-hidden="true" /> Mute for 1 hour
                  </ContextMenu.Item>
                  <ContextMenu.Item className={menuItemClass} onSelect={() => void applyMute(true, 8 * 60, "8 hours")}>
                    <Clock aria-hidden="true" /> Mute for 8 hours
                  </ContextMenu.Item>
                  <ContextMenu.Item className={menuItemClass} onSelect={() => void applyMute(true, 24 * 60, "1 day")}>
                    <Clock aria-hidden="true" /> Mute for 1 day
                  </ContextMenu.Item>
                  <ContextMenu.Item className={menuItemClass} onSelect={() => void applyMute(true, null, "forever")}>
                    <BellOff aria-hidden="true" /> Mute forever
                  </ContextMenu.Item>
                </>
              ))}

            {room.kind === "dm" && (
              <>
                <ContextMenu.Separator className={menuSeparatorClass} />
                <ContextMenu.Item
                  className={cn(menuItemClass, menuDangerItemClass)}
                  onSelect={() => useRoomUi.getState().askRoomAction({ room, mode: "delete" })}
                >
                  <Trash2 aria-hidden="true" /> Delete chat
                </ContextMenu.Item>
              </>
            )}

            {room.kind === "group" && (
              <>
                <ContextMenu.Separator className={menuSeparatorClass} />
                <ContextMenu.Item
                  className={cn(menuItemClass, menuDangerItemClass)}
                  onSelect={() => useRoomUi.getState().askRoomAction({ room, mode: "leave" })}
                >
                  <LogOut aria-hidden="true" /> Leave group
                </ContextMenu.Item>
                {room.myRole === "owner" && (
                  <ContextMenu.Item
                    className={cn(menuItemClass, menuDangerItemClass)}
                    onSelect={() => useRoomUi.getState().askRoomAction({ room, mode: "delete" })}
                  >
                    <Trash2 aria-hidden="true" /> Delete group
                  </ContextMenu.Item>
                )}
              </>
            )}

            {room.kind === "saved" && (
              <ContextMenu.Item
                className={cn(menuItemClass, menuDangerItemClass)}
                onSelect={() => useRoomUi.getState().askRoomAction({ room, mode: "delete" })}
              >
                <Trash2 aria-hidden="true" /> Clear saved messages
              </ContextMenu.Item>
            )}
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    </motion.li>
  );
}

function SidebarMenu({
  onOpenSettings,
  onOpenBackground,
  onOpenNotifications,
  onCreateGroup,
  onNewDm,
  onOpenSaved,
  onNavigate,
}: {
  onOpenSettings: () => void;
  onOpenBackground: () => void;
  onOpenNotifications: () => void;
  onCreateGroup: () => void;
  onNewDm: () => void;
  onOpenSaved: () => void;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, setUser } = useAuth();
  const canInstall = useInstallPrompt((state) => !!state.deferred);
  const install = useInstallPrompt((state) => state.install);
  const { preference, setPreference } = useTheme();

  const handleLogout = async () => {
    await authApi.logout().catch(() => undefined);
    setUser(null);
    queryClient.clear();
    router.replace("/auth");
    router.refresh();
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Main menu"
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-raised hover:text-ink data-[state=open]:bg-raised data-[state=open]:text-ink"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={cn(menuContentClass, "w-64")} align="start" sideOffset={8} collisionPadding={12}>
          <DropdownMenu.Item
            onSelect={() => {
              if (user?.avatarUrl) {
                useLightbox.getState().open({
                  src: user.avatarUrl,
                  fileName: `${user.username}.webp`,
                  sender: user.displayName,
                });
              } else {
                onOpenSettings();
              }
            }}
            className="flex cursor-pointer items-center gap-3 rounded-[14px] px-2.5 py-2 outline-none transition-colors hover:bg-raised focus:bg-raised"
          >
            <Avatar name={user?.displayName || "?"} src={user?.avatarUrl} className="size-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink" dir="auto">
                {user?.displayName || "Account"}
              </p>
              <p className="truncate text-xs text-subtle">
                @{user?.username}
                {user?.avatarUrl ? " · View photo" : ""}
              </p>
            </div>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className={menuSeparatorClass} />

          <DropdownMenu.Item className={menuItemClass} onSelect={onOpenSaved}>
            <Bookmark aria-hidden="true" /> Saved Messages
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onCreateGroup}>
            <Users aria-hidden="true" /> New private room
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onNewDm}>
            <MessageSquarePlus aria-hidden="true" /> New message
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onOpenBackground}>
            <ImageIcon aria-hidden="true" /> Chat background
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onOpenNotifications}>
            <Bell aria-hidden="true" /> Notifications &amp; alerts
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onOpenSettings}>
            <Settings aria-hidden="true" /> Settings &amp; profile
          </DropdownMenu.Item>

          <DropdownMenu.Separator className={menuSeparatorClass} />
          {user?.isAdmin && (
            <DropdownMenu.Item asChild className={menuItemClass}>
              <Link href="/admin" onClick={onNavigate}>
                <Shield aria-hidden="true" /> Admin panel
              </Link>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item asChild className={menuItemClass}>
            <Link href="/streams" onClick={onNavigate}>
              <MonitorPlay aria-hidden="true" /> Screen streaming
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={menuItemClass}>
            <Link href="/" onClick={onNavigate}>
              <Home aria-hidden="true" /> Home
            </Link>
          </DropdownMenu.Item>

          <DropdownMenu.Separator className={menuSeparatorClass} />
          <div className="px-2.5 py-1.5">
            <p className="mb-1.5 text-[11px] font-medium text-subtle">Appearance</p>
            <div className="grid grid-cols-3 gap-1 rounded-full bg-input-pill p-0.5" role="group" aria-label="Appearance">
              {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
                const selected = preference === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPreference(value)}
                    aria-pressed={selected}
                    className={cn(
                      "relative flex h-7 items-center justify-center gap-1 rounded-full text-xs font-medium transition-colors duration-150",
                      selected ? "text-ink" : "text-muted hover:text-ink",
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="sidebar-theme-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full bg-surface shadow-sm"
                      />
                    )}
                    <Icon className="relative z-[1] size-3" aria-hidden="true" />
                    <span className="relative z-[1]">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {canInstall && (
            <>
              <DropdownMenu.Separator className={menuSeparatorClass} />
              <DropdownMenu.Item className={menuItemClass} onSelect={() => void install()}>
                <Download aria-hidden="true" /> Install app
              </DropdownMenu.Item>
            </>
          )}

          <DropdownMenu.Separator className={menuSeparatorClass} />
          <DropdownMenu.Item className={cn(menuItemClass, menuDangerItemClass)} onSelect={() => void handleLogout()}>
            <LogOut aria-hidden="true" /> Log out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function SidebarContent({
  currentRoom,
  pillLayoutId,
  onClose,
}: {
  currentRoom: RoomInfo;
  pillLayoutId: string;
  onClose?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [{ folder, direction }, setFolderState] = useState<{ folder: FolderTab; direction: number }>({
    folder: "all",
    direction: 1,
  });
  const [joining, setJoining] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [creatingDm, setCreatingDm] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("profile");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [passwordPrompt, setPasswordPrompt] = useState<{ code: string; preview: RoomJoinPreview } | null>(null);

  const selectFolder = (next: FolderTab) => {
    if (next === folder) return;
    const dir = FOLDER_ORDER.indexOf(next) > FOLDER_ORDER.indexOf(folder) ? 1 : -1;
    setFolderState({ folder: next, direction: dir });
  };

  const roomsQuery = useQuery({
    queryKey: ["rooms"],
    queryFn: () => roomsApi.list(),
    staleTime: 15_000,
    enabled: !!user,
  });

  const normalizedQuery = query.trim().toLowerCase();
  const parsedCode = normalizeRoomCode(query);

  const userSearchQuery = useQuery({
    queryKey: ["users", "sidebar-search", normalizedQuery],
    queryFn: () => usersApi.search(normalizedQuery),
    enabled: normalizedQuery.length >= 2 && !parsedCode && !!user,
    staleTime: 15_000,
  });

  const fetchedRooms = roomsQuery.data?.rooms ?? (currentRoom.isDraft ? [] : [currentRoom]);
  const allRooms = [...fetchedRooms].sort((a,b)=>(b.pinnedAt??"").localeCompare(a.pinnedAt??""));
  const directRooms = allRooms.filter((r) => r.kind === "dm" || r.kind === "saved");
  const groupRooms = allRooms.filter((r) => r.kind === "group" || r.kind === "lounge");

  const folderRooms =
    folder === "direct" ? directRooms : folder === "groups" ? groupRooms : allRooms;

  const visibleRooms = normalizedQuery
    ? folderRooms.filter(
        (r) =>
          r.title.toLowerCase().includes(normalizedQuery) ||
          r.id.toLowerCase().includes(normalizedQuery) ||
          (r.peer?.username.toLowerCase().includes(normalizedQuery.replace(/^@/, "")) ?? false),
      )
    : folderRooms;

  const searchPeople = (userSearchQuery.data?.users ?? []).filter((u) => u.id !== user?.id);

  const countUnread = (list: RoomInfo[]) =>
    list.reduce((sum, r) => sum + (r.id === currentRoom.id || r.muted ? 0 : (r.unreadCount ?? 0)), 0);

  const tabs: { id: FolderTab; label: string; count: number; unread: number }[] = [
    { id: "all", label: "All", count: allRooms.length, unread: countUnread(allRooms) },
    { id: "direct", label: "Direct", count: directRooms.length, unread: countUnread(directRooms) },
    { id: "groups", label: "Groups", count: groupRooms.length, unread: countUnread(groupRooms) },
  ];

  const joinByCode = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!parsedCode || joining) return;
    setJoining(true);
    try {
      const { room } = await roomsApi.join(parsedCode);
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setQuery("");
      onClose?.();
      router.push(room.href);
    } catch (error) {
      const preview = extractPasswordPreview(error);
      if (preview) {
        setPasswordPrompt({ code: parsedCode, preview });
        setJoining(false);
        return;
      }
      sileo.error({
        title: error instanceof ApiError && error.status === 404 ? "Group not found" : "Couldn't join group",
        description: error instanceof ApiError ? error.message : "Double-check the invite code and try again.",
      });
    } finally {
      setJoining(false);
    }
  };

  const openSaved = async () => {
    try {
      const { room } = await roomsApi.saved();
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      onClose?.();
      router.push(room.href);
    } catch {
      // ignore
    }
  };

  const openDmWith = async (target: UserPublic) => {
    try {
      const existingCached = allRooms.find((r) => r.kind === "dm" && r.peer?.id === target.id);
      if (existingCached) {
        setQuery("");
        onClose?.();
        router.push(existingCached.href);
        return;
      }
      const { room } = await roomsApi.lookupDm({ userId: target.id });
      setQuery("");
      onClose?.();
      router.push(room ? room.href : `/dm/${target.id}`);
    } catch (error) {
      sileo.error({ title: "Couldn't open chat", description: error instanceof ApiError ? error.message : undefined });
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col">
      {/* Top menu + inset dark pill search bar */}
      <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-3">
        <SidebarMenu
          onOpenSettings={() => {
            setSettingsTab("profile");
            setSettingsOpen(true);
          }}
          onOpenBackground={() => {
            setSettingsTab("background");
            setSettingsOpen(true);
          }}
          onOpenNotifications={() => {
            setSettingsTab("notifications");
            setSettingsOpen(true);
          }}
          onCreateGroup={() => setCreatingGroup(true)}
          onNewDm={() => setCreatingDm(true)}
          onOpenSaved={() => void openSaved()}
          onNavigate={onClose}
        />
        <form onSubmit={joinByCode} className="relative flex min-w-0 flex-1 items-center">
          <Search className="pointer-events-none absolute left-3.5 size-4 text-subtle" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search or invite code"
            aria-label="Search chats, @username, or invite code"
            autoComplete="off"
            spellCheck={false}
            className="h-10 w-full rounded-full bg-input-pill pl-10 pr-8 text-sm text-ink outline-none ring-1 ring-transparent transition-[background-color,box-shadow] duration-150 placeholder:text-subtle focus:ring-accent"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 flex size-6 items-center justify-center rounded-full text-subtle hover:bg-raised hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </form>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rooms drawer"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink lg:hidden"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Telegram folder tabs row: All / Direct / Groups with spring-gliding pill */}
      <div className="flex shrink-0 items-center gap-1 border-b border-line px-3 pb-2.5 pt-0.5" role="tablist" aria-label="Chat folders">
        {tabs.map((tab) => {
          const selected = folder === tab.id;
          const badgeValue = tab.unread > 0 ? tab.unread : tab.count;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => selectFolder(tab.id)}
              className={cn(
                "relative inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors duration-150",
                selected ? "text-accent-text" : "text-muted hover:bg-raised/70 hover:text-ink",
              )}
            >
              {selected && (
                <motion.span
                  layoutId="sidebar-folder-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-full bg-accent-subtle"
                />
              )}
              <span className="relative z-[1]">{tab.label}</span>
              <span
                className={cn(
                  "relative z-[1] inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums leading-none transition-colors duration-150",
                  tab.unread > 0
                    ? "bg-accent text-accent-ink"
                    : selected
                      ? "bg-accent text-accent-ink"
                      : "bg-raised text-muted",
                )}
              >
                {badgeValue > 99 ? "99+" : badgeValue}
              </span>
            </button>
          );
        })}
      </div>

      {/* Directional Carousel Chat List */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false} custom={direction}>
          <motion.nav
            key={folder}
            custom={direction}
            variants={folderCarouselVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Chats"
            className="absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain p-2 pb-20"
          >
            {parsedCode && (
              <button
                type="button"
                onClick={() => void joinByCode()}
                disabled={joining}
                className="mb-1.5 flex w-full items-center gap-3 rounded-[14px] bg-accent-subtle px-2.5 py-2 text-left transition-colors hover:bg-accent/25"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink">
                  {joining ? <Spinner className="size-4" /> : <ArrowRight className="size-5" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-accent-text">Join private room via invite</span>
                  <span className="block truncate font-mono text-xs text-muted" translate="no">
                    {parsedCode}
                  </span>
                </span>
              </button>
            )}

            <ul className="space-y-0.5">
              <AnimatePresence initial={false}>
                {visibleRooms.map((room) => (
                  <SidebarRoomItem
                    key={room.id}
                    room={room}
                    active={currentRoom.id === room.id}
                    pillLayoutId={`${pillLayoutId}-${folder}`}
                    onClose={onClose}
                  />
                ))}
              </AnimatePresence>
            </ul>

            {/* Live @username Global Search Section when searching */}
            {normalizedQuery.length >= 2 && searchPeople.length > 0 && (
              <div className="mt-3 border-t border-line pt-2.5">
                <p className="px-2.5 pb-1 text-[11px] font-semibold text-subtle">People on Gosip</p>
                <ul className="space-y-0.5">
                  {searchPeople.map((person) => (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => void openDmWith(person)}
                        className="flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2 text-left transition-colors hover:bg-raised"
                      >
                        <Avatar name={person.displayName} src={person.avatarUrl} className="size-10" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink" dir="auto">
                            {person.displayName}
                          </span>
                          <span className="block truncate text-xs text-accent-text">@{person.username}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {visibleRooms.length === 0 && searchPeople.length === 0 && !parsedCode && (
              <p className="px-4 py-8 text-center text-xs leading-relaxed text-subtle">
                {normalizedQuery
                  ? "No chats or users found. Paste a 12-character invite code to join a room."
                  : "No chats here yet. Tap the pencil button below to start one."}
              </p>
            )}
          </motion.nav>
        </AnimatePresence>
      </div>

      {/* Circular Violet Pencil FAB -> Telegram New Chat Menu */}
      <div className="pointer-events-none absolute bottom-3.5 right-3.5">
        <DropdownMenu.Root>
          <Tip label="New chat or private room" side="left">
            <DropdownMenu.Trigger asChild>
              <motion.button
                type="button"
                aria-label="New chat or private room"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                transition={SPRING_SNAPPY}
                className="pointer-events-auto flex size-12 items-center justify-center rounded-full bg-accent text-accent-ink shadow-md transition-colors duration-150 hover:bg-accent-hover"
              >
                <Pencil className="size-5" aria-hidden="true" />
              </motion.button>
            </DropdownMenu.Trigger>
          </Tip>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className={cn(menuContentClass, "w-52")} side="top" align="end" sideOffset={10}>
              <DropdownMenu.Item className={menuItemClass} onSelect={() => setCreatingGroup(true)}>
                <Users aria-hidden="true" /> New private room
              </DropdownMenu.Item>
              <DropdownMenu.Item className={menuItemClass} onSelect={() => setCreatingDm(true)}>
                <MessageSquarePlus aria-hidden="true" /> New direct message
              </DropdownMenu.Item>
              <DropdownMenu.Item className={menuItemClass} onSelect={() => void openSaved()}>
                <Bookmark aria-hidden="true" /> Saved Messages
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <CreateRoomDialog open={creatingGroup} onOpenChange={setCreatingGroup} />
      <NewDmDialog open={creatingDm} onOpenChange={setCreatingDm} />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} initialTab={settingsTab} />
      <RoomPasswordDialog
        preview={passwordPrompt?.preview ?? null}
        inviteCode={passwordPrompt?.code ?? null}
        onClose={() => setPasswordPrompt(null)}
        onJoined={(href) => {
          setQuery("");
          onClose?.();
          router.push(href);
        }}
      />
    </div>
  );
}

export function RoomSidebar({ currentRoom }: { currentRoom: RoomInfo }) {
  const open = useRoomUi((state) => state.sidebarOpen);
  const setOpen = useRoomUi((state) => state.setSidebarOpen);
  const isDesktop = useMediaQuery("(min-width: 1024px)", true);

  return (
    <>
      <aside
        aria-label="Chat rooms"
        className="relative z-[1] hidden h-full w-[328px] shrink-0 p-2.5 pr-0 lg:flex xl:w-[348px]"
      >
        <div className="tg-island flex h-full w-full overflow-hidden rounded-[22px]">
          <SidebarContent currentRoom={currentRoom} pillLayoutId="sidebar-active-room-desktop" />
        </div>
      </aside>

      {!isDesktop && (
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[100] bg-scrim backdrop-blur-[3px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
            <Dialog.Content
              aria-describedby={undefined}
              className="tg-island fixed inset-y-2 left-2 z-[101] w-[min(86vw,340px)] overflow-hidden overscroll-contain rounded-[22px] outline-none data-[state=open]:animate-drawer-in data-[state=closed]:animate-drawer-out"
            >
              <Dialog.Title className="sr-only">Chats</Dialog.Title>
              <SidebarContent
                currentRoom={currentRoom}
                pillLayoutId="sidebar-active-room-mobile"
                onClose={() => setOpen(false)}
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}
