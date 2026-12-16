"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bookmark,
  Download,
  Hash,
  Home,
  LogOut,
  Menu,
  MessageSquarePlus,
  Monitor,
  MonitorPlay,
  Moon,
  Pencil,
  Search,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog, DropdownMenu } from "radix-ui";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Spinner } from "@/components/ui/Spinner";
import { Tip } from "@/components/ui/Tip";
import { menuContentClass, menuDangerItemClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { SettingsDialog } from "@/features/auth/SettingsDialog";
import { useAuth } from "@/features/auth/store";
import { useInstallPrompt } from "@/features/pwa/store";
import { CreateRoomDialog } from "@/features/rooms/CreateRoomDialog";
import { NewDmDialog } from "@/features/rooms/NewDmDialog";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { SPRING_PILL, SPRING_SNAPPY } from "@/lib/motion";
import { useTheme, type ThemePreference } from "@/lib/theme";
import { normalizeRoomCode, type LastMessagePreview, type RoomInfo, type UserPublic } from "@/shared/chat";
import { ApiError, authApi, roomsApi, usersApi } from "../api";
import { useRoomUi } from "../stores/room";

type FolderTab = "all" | "direct" | "groups";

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

function SidebarMenu({
  onOpenSettings,
  onCreateGroup,
  onNewDm,
  onOpenSaved,
  onNavigate,
}: {
  onOpenSettings: () => void;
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
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar name={user?.displayName || "?"} src={user?.avatarUrl} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink" dir="auto">
                {user?.displayName || "Account"}
              </p>
              <p className="truncate text-xs text-subtle">@{user?.username}</p>
            </div>
          </div>
          <DropdownMenu.Separator className={menuSeparatorClass} />

          <DropdownMenu.Item className={menuItemClass} onSelect={onOpenSaved}>
            <Bookmark aria-hidden="true" /> Saved Messages
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onCreateGroup}>
            <Users aria-hidden="true" /> New group
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onNewDm}>
            <MessageSquarePlus aria-hidden="true" /> New message
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onOpenSettings}>
            <Settings aria-hidden="true" /> Settings & profile
          </DropdownMenu.Item>

          <DropdownMenu.Separator className={menuSeparatorClass} />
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

function SidebarContent({ currentRoom, onClose }: { currentRoom: RoomInfo; onClose?: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState<FolderTab>("all");
  const [joining, setJoining] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [creatingDm, setCreatingDm] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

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

  const allRooms = roomsQuery.data?.rooms ?? [currentRoom];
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

  const tabs: { id: FolderTab; label: string; count: number }[] = [
    { id: "all", label: "All", count: allRooms.length },
    { id: "direct", label: "Direct", count: directRooms.length },
    { id: "groups", label: "Groups", count: groupRooms.length },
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
      const { room } = await roomsApi.dm({ userId: target.id });
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setQuery("");
      onClose?.();
      router.push(room.href);
    } catch (error) {
      sileo.error({ title: "Couldn't open chat", description: error instanceof ApiError ? error.message : undefined });
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col">
      {/* Top menu + inset dark pill search bar */}
      <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-3">
        <SidebarMenu
          onOpenSettings={() => setSettingsOpen(true)}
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
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setFolder(tab.id)}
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
                  selected ? "bg-accent text-accent-ink" : "bg-raised text-muted",
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Chat list */}
      <nav aria-label="Chats" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-20">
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
              <span className="block truncate text-sm font-semibold text-accent-text">Join group via invite</span>
              <span className="block truncate font-mono text-xs text-muted" translate="no">
                {parsedCode}
              </span>
            </span>
          </button>
        )}

        <ul className="space-y-0.5">
          <AnimatePresence initial={false}>
            {visibleRooms.map((room) => {
              const active = currentRoom.id === room.id;
              return (
                <motion.li
                  key={room.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                >
                  <Link
                    href={room.href}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-[14px] px-2.5 py-2 transition-[background-color,transform] duration-150 active:scale-[0.985]",
                      active ? "bg-accent text-accent-ink" : "text-ink hover:bg-raised",
                    )}
                  >
                    <RoomAvatar room={room} active={active} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[14.5px] font-semibold" dir="auto">
                          {room.title}
                        </span>
                        {room.lastMessage?.createdAt && (
                          <span
                            className={cn(
                              "shrink-0 text-[11px] tabular-nums",
                              active ? "text-white/80" : "text-subtle",
                            )}
                          >
                            {formatTime(room.lastMessage.createdAt)}
                          </span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 block truncate text-[13px]",
                          active ? "text-white/85" : "text-muted",
                        )}
                        dir="auto"
                      >
                        {formatPreview(room)}
                      </span>
                    </span>
                  </Link>
                </motion.li>
              );
            })}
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
              ? "No chats or users found. Paste a 12-character invite code to join a group."
              : "No chats here yet. Tap the pencil button below to start one."}
          </p>
        )}
      </nav>

      {/* Circular Violet Pencil FAB -> Telegram New Chat Menu */}
      <div className="pointer-events-none absolute bottom-3.5 right-3.5">
        <DropdownMenu.Root>
          <Tip label="New chat or group" side="left">
            <DropdownMenu.Trigger asChild>
              <motion.button
                type="button"
                aria-label="New chat or group"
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
                <Users aria-hidden="true" /> New group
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
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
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
          <SidebarContent currentRoom={currentRoom} />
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
              <SidebarContent currentRoom={currentRoom} onClose={() => setOpen(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}
