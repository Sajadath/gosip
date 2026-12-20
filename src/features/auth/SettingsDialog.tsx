"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Camera,
  Check,
  Image as ImageIcon,
  Laptop,
  LogOut,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  User as UserIcon,
  Volume2,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { Dialog as RadixDialog } from "radix-ui";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { sileo } from "sileo";
import {BackgroundPush} from "./BackgroundPush"
import { Avatar } from "@/components/ui/Avatar";
import { AvatarCropDialog } from "@/components/ui/AvatarCropDialog";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, authApi } from "@/features/chat/api";
import { CHAT_BG_PRESETS, ChatBackgroundSurface } from "@/features/chat/components/ChatBackgroundLayer";
import { playNotificationChime } from "@/features/notifications/sound";
import { useNotifications } from "@/features/notifications/store";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { EASE_SMOOTH, SPRING_PILL } from "@/lib/motion";
import { LIMITS, type ChatBgPreset } from "@/shared/chat";
import { useAuth } from "./store";

export type SettingsTab = "profile" | "background" | "notifications" | "security" | "account";
const TAB_ORDER: SettingsTab[] = ["profile", "background", "notifications", "security", "account"];

const settingsPanelVariants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction * 18,
    scale: 0.988,
    filter: "blur(4px)",
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    filter: "blur(0px)",
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -18,
    scale: 0.988,
    filter: "blur(4px)",
  }),
};

function ProgressRing({ progress }: { progress: number }) {
  const r = 34;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - Math.max(0.05, Math.min(1, progress)));
  return (
    <svg viewBox="0 0 76 76" className="pointer-events-none absolute inset-0 size-full -rotate-90">
      <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="3.5" />
      <circle
        cx="38"
        cy="38"
        r={r}
        fill="none"
        stroke="white"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className="transition-[stroke-dashoffset] duration-150"
      />
    </svg>
  );
}

function MeasuredPanel({
  onMeasure,
  children,
}: {
  onMeasure: (height: number) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isPresent = useIsPresent();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !isPresent) return;

    const emit = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) onMeasure(h);
    };
    emit();

    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(emit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isPresent, onMeasure]);

  return (
    <div ref={ref} className="px-4 pb-5 pt-2">
      {children}
    </div>
  );
}

/**
 * Morphism height-animated settings viewport:
 * - Measures ONLY the active incoming tab via `useIsPresent()` (exiting tabs never affect height)
 * - Clamps to available viewport height (88dvh - header & tabs)
 * - Locks overflow-hidden during height morphs and uses zero-width-shift sheet scrolling
 *   so scrollbars never flash or reflow text.
 */
function SettingsViewport({
  tab,
  direction,
  children,
}: {
  tab: SettingsTab;
  direction: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);

  const [naturalHeight, setNaturalHeight] = useState<number | null>(null);
  const [maxHeight, setMaxHeight] = useState<number>(() =>
    typeof window !== "undefined" ? Math.max(260, Math.floor(window.innerHeight * 0.88 - 114)) : 620,
  );
  const [readyToAnimate, setReadyToAnimate] = useState(false);
  const [morphing, setMorphing] = useState(false);

  useEffect(() => {
    const updateMax = () => {
      setMaxHeight(Math.max(260, Math.floor(window.innerHeight * 0.88 - 114)));
    };
    window.addEventListener("resize", updateMax);
    return () => window.removeEventListener("resize", updateMax);
  }, []);

  const handleMeasure = useCallback((measured: number) => {
    setNaturalHeight((prev) => {
      if (prev !== null && prev !== measured) {
        setReadyToAnimate(true);
        setMorphing(true);
      }
      return measured;
    });
  }, []);

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [tab]);

  const clampedHeight = naturalHeight !== null ? Math.min(naturalHeight, maxHeight) : undefined;
  const needsScroll = naturalHeight !== null && naturalHeight > maxHeight + 1;
  const animateSmoothly = readyToAnimate && !reduced;

  return (
    <motion.div
      ref={scrollRef}
      initial={false}
      animate={clampedHeight !== undefined ? { height: clampedHeight } : undefined}
      transition={
        animateSmoothly
          ? { type: "spring", stiffness: 360, damping: 36, mass: 0.85 }
          : { duration: 0 }
      }
      onAnimationComplete={() => setMorphing(false)}
      className={cn(
        "settings-scroll relative min-h-0 overscroll-contain",
        !morphing && needsScroll ? "overflow-y-auto overflow-x-hidden" : "overflow-hidden",
      )}
    >
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.div
          key={tab}
          custom={direction}
          variants={reduced ? undefined : settingsPanelVariants}
          initial={reduced ? false : "enter"}
          animate="center"
          exit={reduced ? { opacity: 0 } : "exit"}
          transition={{ duration: reduced ? 0 : 0.24, ease: EASE_SMOOTH }}
          className="w-full"
        >
          <MeasuredPanel onMeasure={handleMeasure}>{children}</MeasuredPanel>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}

export function SettingsDialog({
  open,
  onOpenChange,
  initialTab = "profile",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: SettingsTab;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, setUser } = useAuth();
  const [{ tab, direction }, setTabState] = useState<{ tab: SettingsTab; direction: number }>({
    tab: initialTab,
    direction: 1,
  });

  const selectTab = (next: SettingsTab) => {
    if (next === tab) return;
    const dir = TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(tab) ? 1 : -1;
    setTabState({ tab: next, direction: dir });
  };

  // Profile fields
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState<number | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Chat background fields
  const [bgPreset, setBgPreset] = useState<ChatBgPreset>(user?.chatBackground?.preset ?? "default");
  const [bgBlur, setBgBlur] = useState<number>(user?.chatBackground?.blur ?? 0);
  const [bgDim, setBgDim] = useState<number>(user?.chatBackground?.dim ?? 25);
  const [bgUploadProgress, setBgUploadProgress] = useState<number | null>(null);
  const [savingBg, setSavingBg] = useState(false);
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  // Password fields
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Notification preferences
  const soundEnabled = useNotifications((s) => s.soundEnabled);
  const bannersEnabled = useNotifications((s) => s.bannersEnabled);
  const desktopEnabled = useNotifications((s) => s.desktopEnabled);
  const setSoundEnabled = useNotifications((s) => s.setSoundEnabled);
  const setBannersEnabled = useNotifications((s) => s.setBannersEnabled);
  const setDesktopEnabled = useNotifications((s) => s.setDesktopEnabled);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | "unsupported">(() =>
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported",
  );

  const requestDesktopPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const result = await Notification.requestPermission();
      setBrowserPerm(result);
      if (result === "granted") {
        setDesktopEnabled(true);
        sileo.success({ title: "Desktop notifications enabled" });
      } else if (result === "denied") {
        sileo.warning({
          title: "Notifications blocked by browser",
          description: "Allow notifications for this site in your browser settings.",
        });
      }
    } catch {
      // ignore
    }
  };

  // Delete account
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  const sessionsQuery = useQuery({
    queryKey: ["auth", "sessions"],
    queryFn: () => authApi.sessions(),
    enabled: open && tab === "security",
  });

  const [prevOpen, setPrevOpen] = useState(false);
  if (open && !prevOpen) {
    setPrevOpen(true);
    setTabState({ tab: initialTab, direction: 1 });
    if (user) {
      setDisplayName(user.displayName);
      setUsername(user.username);
      setBio(user.bio);
      setBgPreset(user.chatBackground?.preset ?? "default");
      setBgBlur(user.chatBackground?.blur ?? 0);
      setBgDim(user.chatBackground?.dim ?? 25);
    }
    setCurrentPassword("");
    setNewPassword("");
    setDeletePassword("");
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
  };

  if (!user) return null;

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      const { user: updated } = await authApi.updateProfile({
        displayName: displayName.trim(),
        username: username.trim().replace(/^@+/, ""),
        bio: bio.trim(),
      });
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({ title: "Profile updated" });
    } catch (err) {
      sileo.error({ title: "Couldn't update profile", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setSavingProfile(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    setAvatarProgress(0.05);
    try {
      const { promise } = authApi.uploadAvatar(file, ({ fraction }) => setAvatarProgress(fraction));
      const { user: updated } = await promise;
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({ title: "Profile photo updated" });
    } catch (err) {
      sileo.error({ title: "Upload failed", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setAvatarProgress(null);
    }
  };

  const removeAvatar = async () => {
    try {
      const { user: updated } = await authApi.removeAvatar();
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({ title: "Profile photo removed" });
    } catch (err) {
      sileo.error({ title: "Couldn't remove photo", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  const uploadBackground = async (file: File) => {
    setBgUploadProgress(0.05);
    try {
      const { promise } = authApi.uploadBackground(file, ({ fraction }) => setBgUploadProgress(fraction));
      const { user: updated } = await promise;
      setUser(updated);
      setBgPreset(updated.chatBackground.preset);
      setBgBlur(updated.chatBackground.blur);
      setBgDim(updated.chatBackground.dim);
      sileo.success({ title: "Chat background saved" });
    } catch (err) {
      sileo.error({ title: "Background upload failed", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setBgUploadProgress(null);
    }
  };

  const saveBackground = async (override?: { preset?: ChatBgPreset; blur?: number; dim?: number }) => {
    if (savingBg) return;
    setSavingBg(true);
    try {
      const { user: updated } = await authApi.updateBackground({
        preset: override?.preset ?? bgPreset,
        blur: override?.blur ?? bgBlur,
        dim: override?.dim ?? bgDim,
      });
      setUser(updated);
      setBgPreset(updated.chatBackground.preset);
      setBgBlur(updated.chatBackground.blur);
      setBgDim(updated.chatBackground.dim);
      sileo.success({ title: "Chat background saved" });
    } catch (err) {
      sileo.error({ title: "Couldn't save background", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setSavingBg(false);
    }
  };

  const resetBackground = async () => {
    if (savingBg) return;
    setSavingBg(true);
    try {
      const { user: updated } = await authApi.resetBackground();
      setUser(updated);
      setBgPreset("default");
      setBgBlur(0);
      setBgDim(25);
      sileo.success({ title: "Reset to default background" });
    } catch (err) {
      sileo.error({ title: "Couldn't reset background", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setSavingBg(false);
    }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (savingPassword) return;
    setSavingPassword(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      void sessionsQuery.refetch();
      sileo.success({ title: "Password updated", description: "Other active sessions were signed out." });
    } catch (err) {
      sileo.error({ title: "Couldn't change password", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setSavingPassword(false);
    }
  };

  const revokeSession = async (id?: string) => {
    try {
      const data = await authApi.revokeSession(id);
      queryClient.setQueryData(["auth", "sessions"], data);
      sileo.success({ title: id ? "Session terminated" : "All other sessions signed out" });
    } catch (err) {
      sileo.error({ title: "Couldn't revoke session", description: err instanceof ApiError ? err.message : undefined });
    }
  };

  const logout = async () => {
    await authApi.logout().catch(() => undefined);
    setUser(null);
    queryClient.clear();
    onOpenChange(false);
    router.replace("/auth");
    router.refresh();
  };

  const deleteAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (deletingAccount || !deletePassword) return;
    setDeletingAccount(true);
    try {
      await authApi.deleteAccount(deletePassword);
      setUser(null);
      queryClient.clear();
      onOpenChange(false);
      sileo.success({ title: "Account permanently deleted" });
      router.replace("/auth");
      router.refresh();
    } catch (err) {
      sileo.error({ title: "Couldn't delete account", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setDeletingAccount(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: typeof UserIcon }[] = [
    { id: "profile", label: "Profile", icon: UserIcon },
    { id: "background", label: "Chat BG", icon: ImageIcon },
    { id: "notifications", label: "Alerts", icon: Bell },
    { id: "security", label: "Security", icon: Shield },
    { id: "account", label: "Account", icon: LogOut },
  ];

  const previewBg = {
    preset: bgPreset,
    imageUrl: user.chatBackground?.imageUrl ?? null,
    blur: bgBlur,
    dim: bgDim,
  };

  return (
    <>
      <RadixDialog.Root open={open} onOpenChange={handleOpenChange}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-[100] bg-scrim backdrop-blur-[3px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
          <RadixDialog.Content
            aria-describedby={undefined}
            className="tg-island fixed left-1/2 top-1/2 z-[101] flex max-h-[88dvh] w-[calc(100vw-1.5rem)] max-w-[490px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[24px] outline-none data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out"
          >
            <header className="flex h-14 shrink-0 items-center justify-between px-4">
              <RadixDialog.Title className="text-base font-semibold tracking-tight text-ink">Settings</RadixDialog.Title>
              <RadixDialog.Close asChild>
                <IconButton label="Close settings" size="icon-sm" tooltip={false}>
                  <X aria-hidden="true" />
                </IconButton>
              </RadixDialog.Close>
            </header>

            {/* Segmented Morphism Pill Tabs */}
            <div className="shrink-0 px-4 pb-2.5">
              <div className="grid grid-cols-5 gap-1 rounded-[16px] bg-input-pill p-1 ring-1 ring-inset ring-line" role="tablist">
                {tabs.map(({ id, label, icon: Icon }) => {
                  const selected = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => selectTab(id)}
                      className={cn(
                        "relative flex h-8 items-center justify-center gap-1 rounded-[12px] px-1 text-[11.5px] font-semibold transition-colors duration-150",
                        selected ? "text-ink" : "text-muted hover:text-ink",
                      )}
                    >
                      {selected && (
                        <motion.span
                          layoutId="settings-tab-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-[12px] bg-surface shadow-sm ring-1 ring-line"
                        />
                      )}
                      <Icon className={cn("relative z-[1] size-3.5 shrink-0 transition-colors", selected && "text-accent-text")} aria-hidden="true" />
                      <span className="relative z-[1] hidden truncate sm:inline">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <SettingsViewport tab={tab} direction={direction}>
              {tab === "profile" && (
                <form onSubmit={saveProfile} className="space-y-4">
                    <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-input-pill p-4">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        hidden
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setPendingCropFile(file);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={avatarProgress !== null}
                        className="group relative flex size-[76px] items-center justify-center rounded-full"
                        aria-label="Upload and crop profile photo"
                      >
                        <Avatar name={user.displayName} src={user.avatarUrl} className="size-[76px] text-xl" />
                        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                          <Camera className="size-5" aria-hidden="true" />
                        </span>
                        {avatarProgress !== null && (
                          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 text-xs font-semibold tabular-nums text-white">
                            <ProgressRing progress={avatarProgress} />
                            {Math.round(avatarProgress * 100)}%
                          </span>
                        )}
                      </button>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={avatarProgress !== null}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <Camera className="size-3.5" aria-hidden="true" />
                          {user.avatarUrl ? "Change & crop photo" : "Set profile photo"}
                        </Button>
                        {user.avatarUrl && (
                          <Button type="button" variant="ghost" size="sm" onClick={() => void removeAvatar()}>
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="prof-name" className="mb-1.5 block text-xs font-medium text-muted">
                        Display name
                      </label>
                      <input
                        id="prof-name"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        dir="auto"
                        maxLength={LIMITS.maxNameLength}
                        required
                        className="h-10 w-full rounded-full bg-input-pill px-4 text-sm text-ink outline-none ring-1 ring-inset ring-line focus:ring-2 focus:ring-accent"
                      />
                    </div>

                    <div>
                      <label htmlFor="prof-username" className="mb-1.5 block text-xs font-medium text-muted">
                        Username
                      </label>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3.5 text-sm text-subtle">@</span>
                        <input
                          id="prof-username"
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          autoCapitalize="none"
                          spellCheck={false}
                          maxLength={LIMITS.maxUsernameLength}
                          required
                          className="h-10 w-full rounded-full bg-input-pill pl-8 pr-4 text-sm text-ink outline-none ring-1 ring-inset ring-line focus:ring-2 focus:ring-accent"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="prof-bio" className="mb-1.5 block text-xs font-medium text-muted">
                        Bio
                      </label>
                      <textarea
                        id="prof-bio"
                        rows={2}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        dir="auto"
                        maxLength={LIMITS.maxBioLength}
                        placeholder="Write a short bio…"
                        className="w-full resize-none rounded-2xl bg-input-pill px-4 py-2.5 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
                      />
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" variant="primary" disabled={savingProfile}>
                        {savingProfile ? <Spinner className="size-4" /> : "Save changes"}
                      </Button>
                    </div>
                </form>
              )}

              {tab === "background" && (
                <div className="space-y-4">
                    {/* Live Mini Chat Preview */}
                    <div className="tg-wallpaper relative h-36 w-full overflow-hidden rounded-[20px] ring-1 ring-inset ring-line">
                      <ChatBackgroundSurface bg={previewBg} />
                      <div className="relative z-[1] flex h-full flex-col justify-center gap-2 px-4">
                        <div className="max-w-[72%] self-start rounded-[14px] rounded-bl-[4px] bg-bubble-other px-3 py-1.5 text-xs text-ink shadow-sm">
                          Hey! How does this wallpaper look?
                        </div>
                        <div className="max-w-[72%] self-end rounded-[14px] rounded-br-[4px] bg-bubble-mine px-3 py-1.5 text-xs text-bubble-mine-ink shadow-sm">
                          Super clean and saved to my account!
                        </div>
                      </div>
                    </div>

                    {/* Upload Custom Image */}
                    <div className="rounded-[18px] bg-input-pill p-3.5">
                      <input
                        ref={bgFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        hidden
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void uploadBackground(file);
                          e.target.value = "";
                        }}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink">Custom photo wallpaper</p>
                          <p className="text-[11px] text-subtle">Upload your own image (up to 10 MB) — saved to your account</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={bgUploadProgress !== null}
                            onClick={() => bgFileInputRef.current?.click()}
                          >
                            {bgUploadProgress !== null ? (
                              <>
                                <Spinner className="size-3.5" /> {Math.round(bgUploadProgress * 100)}%
                              </>
                            ) : (
                              <>
                                <Upload className="size-3.5" aria-hidden="true" />
                                {user.chatBackground?.imageUrl ? "Replace photo" : "Upload photo"}
                              </>
                            )}
                          </Button>
                          {user.chatBackground?.imageUrl && bgPreset !== "custom" && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={savingBg}
                              onClick={() => {
                                setBgPreset("custom");
                                void saveBackground({ preset: "custom" });
                              }}
                            >
                              Use photo
                            </Button>
                          )}
                        </div>
                      </div>

                      {bgPreset === "custom" && user.chatBackground?.imageUrl && (
                        <div className="mt-3 space-y-2.5 border-t border-line pt-3">
                          <div>
                            <div className="mb-1 flex items-center justify-between text-[11px]">
                              <span className="font-medium text-muted">Background blur</span>
                              <span className="tabular-nums text-subtle">{bgBlur}px</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={16}
                              step={1}
                              value={bgBlur}
                              onChange={(e) => setBgBlur(Number(e.target.value))}
                              className="w-full cursor-pointer accent-[var(--accent)]"
                            />
                          </div>
                          <div>
                            <div className="mb-1 flex items-center justify-between text-[11px]">
                              <span className="font-medium text-muted">Dim overlay (for readability)</span>
                              <span className="tabular-nums text-subtle">{bgDim}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={75}
                              step={5}
                              value={bgDim}
                              onChange={(e) => setBgDim(Number(e.target.value))}
                              className="w-full cursor-pointer accent-[var(--accent)]"
                            />
                          </div>
                          <div className="flex justify-end">
                            <Button type="button" variant="primary" size="sm" disabled={savingBg} onClick={() => void saveBackground()}>
                              {savingBg ? <Spinner className="size-3.5" /> : "Save adjustments"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Built-in Presets */}
                    <div>
                      <p className="mb-2 text-xs font-medium text-muted">Preset themes</p>
                      <div className="grid grid-cols-3 gap-2">
                        {CHAT_BG_PRESETS.map((preset) => {
                          const active = bgPreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              disabled={savingBg}
                              onClick={() => {
                                setBgPreset(preset.id);
                                void saveBackground({ preset: preset.id });
                              }}
                              className={cn(
                                "group relative overflow-hidden rounded-[14px] p-1 text-left transition-all",
                                active ? "ring-2 ring-accent" : "ring-1 ring-line hover:ring-line-strong",
                              )}
                            >
                              <div
                                className="relative h-14 w-full rounded-[10px]"
                                style={{ background: preset.preview }}
                              >
                                {active && (
                                  <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-accent-ink shadow-sm">
                                    <Check className="size-3" aria-hidden="true" />
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 truncate px-1 text-[11px] font-medium text-ink">{preset.label}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {(bgPreset !== "default" || user.chatBackground?.imageUrl) && (
                      <div className="flex justify-end">
                        <Button type="button" variant="ghost" size="sm" disabled={savingBg} onClick={() => void resetBackground()}>
                          <RotateCcw className="size-3.5" aria-hidden="true" /> Reset to default
                        </Button>
                      </div>
                    )}
                </div>
              )}

              {tab === "notifications" && (
                <div className="space-y-3">
                    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[18px] bg-input-pill p-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">In-app popups</p>
                        <p className="mt-0.5 text-xs text-muted">
                          Show live message banners when you receive a DM or group message while in another chat.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={bannersEnabled}
                        onChange={(e) => setBannersEnabled(e.target.checked)}
                        className="size-4.5 shrink-0 accent-[var(--accent)]"
                      />
                    </label>

                    <div className="rounded-[18px] bg-input-pill p-4">
                      <label className="flex cursor-pointer items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">Notification sound</p>
                          <p className="mt-0.5 text-xs text-muted">Play a soft chime for unmuted incoming messages.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={soundEnabled}
                          onChange={(e) => setSoundEnabled(e.target.checked)}
                          className="size-4.5 shrink-0 accent-[var(--accent)]"
                        />
                      </label>
                      <div className="mt-3">
                        <Button type="button" variant="secondary" size="sm" onClick={() => playNotificationChime()}>
                          <Volume2 className="size-3.5" aria-hidden="true" /> Test sound
                        </Button>
                      </div>
                    </div>

                    <div className="rounded-[18px] bg-input-pill p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <BackgroundPush/>
                          <p className="text-sm font-semibold text-ink">Desktop notifications</p>
                          <p className="mt-0.5 text-xs text-muted">
                            Notify you when Gosip is in a background tab. Muted chats and groups stay silent.
                          </p>
                        </div>
                        {browserPerm === "granted" && (
                          <input
                            type="checkbox"
                            checked={desktopEnabled}
                            onChange={(e) => setDesktopEnabled(e.target.checked)}
                            aria-label="Enable desktop notifications"
                            className="mt-1 size-4.5 shrink-0 accent-[var(--accent)]"
                          />
                        )}
                      </div>
                      <div className="mt-3">
                        {browserPerm === "unsupported" ? (
                          <p className="text-xs text-subtle">Not supported by this browser.</p>
                        ) : browserPerm === "granted" ? (
                          <p className="text-xs font-medium text-online">Browser permission granted</p>
                        ) : browserPerm === "denied" ? (
                          <p className="text-xs text-danger">
                            Blocked by browser settings. Enable site notifications in your address bar to turn on.
                          </p>
                        ) : (
                          <Button type="button" variant="primary" size="sm" onClick={() => void requestDesktopPermission()}>
                            <Bell className="size-3.5" aria-hidden="true" /> Enable browser notifications
                          </Button>
                        )}
                      </div>
                    </div>
                </div>
              )}

              {tab === "security" && (
                <div className="space-y-4">
                    <form onSubmit={changePassword} className="space-y-3 rounded-[18px] bg-input-pill p-4">
                      <h3 className="text-xs font-semibold text-muted">Change password</h3>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Current password"
                        autoComplete="current-password"
                        required
                        className="h-10 w-full rounded-full bg-surface px-4 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
                      />
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password (min 8 characters)"
                        autoComplete="new-password"
                        minLength={LIMITS.minPasswordLength}
                        required
                        className="h-10 w-full rounded-full bg-surface px-4 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
                      />
                      <div className="flex justify-end">
                        <Button type="submit" variant="primary" size="sm" disabled={savingPassword}>
                          {savingPassword ? <Spinner className="size-3.5" /> : "Update password"}
                        </Button>
                      </div>
                    </form>

                    <div className="rounded-[18px] bg-input-pill p-4">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-muted">Active sessions</h3>
                        {(sessionsQuery.data?.sessions.length ?? 0) > 1 && (
                          <button
                            type="button"
                            onClick={() => void revokeSession()}
                            className="text-xs font-medium text-danger hover:underline"
                          >
                            Sign out others
                          </button>
                        )}
                      </div>
                      {sessionsQuery.isPending ? (
                        <div className="flex justify-center py-4">
                          <Spinner className="size-4 text-muted" />
                        </div>
                      ) : (
                        <ul className="space-y-1.5">
                          {sessionsQuery.data?.sessions.map((sess) => (
                            <li
                              key={sess.id}
                              className="flex items-center gap-2.5 rounded-xl bg-surface/70 px-3 py-2 text-xs"
                            >
                              <Laptop className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
                              <div className="min-w-0 flex-1">
                                <p className="flex items-center gap-1.5 font-medium text-ink">
                                  <span className="truncate">{sess.userAgent.slice(0, 48)}</span>
                                  {sess.current && (
                                    <span className="shrink-0 rounded-full bg-accent-subtle px-1.5 py-0.5 text-[10px] font-semibold text-accent-text">
                                      Current
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-subtle">
                                  {sess.ipAddress} · active {formatRelative(sess.lastUsedAt)}
                                </p>
                              </div>
                              {!sess.current && (
                                <button
                                  type="button"
                                  onClick={() => void revokeSession(sess.id)}
                                  aria-label="Revoke session"
                                  className="flex size-7 items-center justify-center rounded-full text-subtle transition-colors hover:bg-danger-subtle hover:text-danger"
                                >
                                  <X className="size-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                </div>
              )}

              {tab === "account" && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3 rounded-[18px] bg-input-pill p-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">Sign out</p>
                        <p className="text-xs text-muted">End your current session on this browser.</p>
                      </div>
                      <Button type="button" variant="secondary" size="sm" onClick={() => void logout()}>
                        <LogOut className="size-3.5" aria-hidden="true" /> Log out
                      </Button>
                    </div>

                    <form
                      onSubmit={deleteAccount}
                      className="space-y-3 rounded-[18px] border border-danger/25 bg-danger-subtle/50 p-4"
                    >
                      <div className="flex items-start gap-2.5">
                        <Trash2 className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                        <div>
                          <h3 className="text-sm font-semibold text-danger">Delete account permanently</h3>
                          <p className="mt-0.5 text-xs leading-relaxed text-muted">
                            Removes your profile, photo, Saved Messages, sent messages, and uploaded files from disk to
                            free storage. This cannot be undone.
                          </p>
                        </div>
                      </div>
                      <input
                        type="password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Enter your password to confirm"
                        autoComplete="current-password"
                        required
                        className="h-10 w-full rounded-full bg-surface px-4 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-danger"
                      />
                      <div className="flex justify-end">
                        <Button type="submit" variant="danger" size="sm" disabled={deletingAccount || !deletePassword}>
                          {deletingAccount ? <Spinner className="size-3.5" /> : "Delete my account"}
                        </Button>
                      </div>
                    </form>
                </div>
              )}
            </SettingsViewport>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>

      <AvatarCropDialog
        file={pendingCropFile}
        title="Crop profile photo"
        onCancel={() => setPendingCropFile(null)}
        onConfirm={async (cropped) => {
          setPendingCropFile(null);
          await uploadAvatar(cropped);
        }}
      />
    </>
  );
}
