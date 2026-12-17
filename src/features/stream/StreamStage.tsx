"use client";

import {
  Eye,
  Maximize2,
  MessageSquare,
  MessageSquareOff,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PanelRightClose,
  PanelRightOpen,
  PhoneOff,
  Send,
  Square,
  SwitchCamera,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { IconButton } from "@/components/ui/IconButton";
import { Spinner } from "@/components/ui/Spinner";
import { EmojiInput, type EmojiInputHandle } from "@/features/chat/components/EmojiInput";
import { useSend } from "@/features/chat/hooks/useMessageActions";
import { useMessages } from "@/features/chat/hooks/useMessages";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { formatTime, senderColor } from "@/lib/format";
import { SPRING_BOUNCY, SPRING_PANEL, SPRING_SNAPPY } from "@/lib/motion";
import type { Room, RoomInfo } from "@/shared/chat";
import { streamEngine } from "./engine";
import { useStreamStore } from "./store";

function useLiveTimer(startedAt?: string) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!startedAt) return;
    const startMs = Date.parse(startedAt);
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    tick();
    const id = window.setInterval(tick, 1_000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) return `${hrs}:${String(mins % 60).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/** Compact live chat sidebar mounted directly beside the stream in Theater mode. */
function StreamSideChat({ room, roomTitle }: { room: Room; roomTitle: string }) {
  const { messages } = useMessages(room);
  const send = useSend(room);
  const coarsePointer = useCoarsePointer();
  const [draft, setDraft] = useState("");
  const inputRef = useRef<EmojiInputHandle>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const visibleMessages = messages.slice(-60);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [visibleMessages.length]);

  const submitMessage = () => {
    const text = draft.trim();
    if (!text) return;
    send({ text });
    setDraft("");
    inputRef.current?.clear();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    submitMessage();
  };

  return (
    <aside className="tg-island flex h-full w-full flex-col overflow-hidden rounded-[22px] lg:w-[328px] xl:w-[350px]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-line px-3.5">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink">Stream chat</h3>
          <p className="truncate text-[11px] text-subtle">{roomTitle}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-2.5">
        {visibleMessages.length === 0 ? (
          <p className="py-10 text-center text-xs text-subtle">Say hi in the stream chat…</p>
        ) : (
          visibleMessages.map((msg) => (
            <div key={msg.id} className="flex items-start gap-2 text-xs">
              <Avatar name={msg.sender.name} src={msg.sender.avatarUrl} className="mt-0.5 size-6 text-[9px]" />
              <div className="min-w-0 flex-1">
                <span className="mr-1.5 font-semibold" dir="auto">
                  <span className={senderColor(msg.sender.name)}>{msg.sender.name}</span>
                </span>
                <span className="text-[10px] tabular-nums text-subtle">{formatTime(msg.createdAt)}</span>
                <p className="mt-0.5 break-words text-[13px] leading-snug text-ink" dir="auto">
                  {msg.text ? (
                    <EmojiText text={msg.text} emojiSize={17} />
                  ) : msg.stream ? (
                    `Started stream: ${msg.stream.title}`
                  ) : msg.attachment?.voice ? (
                    "Voice message"
                  ) : (
                    msg.attachment?.fileName || ""
                  )}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="shrink-0 border-t border-line p-2.5">
        <div className="flex items-end gap-1.5 rounded-[20px] bg-input-pill p-1 pl-3 ring-1 ring-inset ring-line focus-within:ring-accent">
          <EmojiInput
            ref={inputRef}
            value={draft}
            onChange={setDraft}
            onSubmit={submitMessage}
            coarsePointer={coarsePointer}
            placeholder="Send a message…"
            placeholderClassName="top-1.5 text-xs leading-5"
            ariaLabel="Stream chat message"
            className="min-h-8 max-h-24 py-1.5 text-xs leading-5"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send chat message"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-opacity disabled:opacity-40"
          >
            <Send className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </aside>
  );
}

/** Twitch/YouTube-style floating pop-up messages over fullscreen or wide video. */
function FloatingChatPopups() {
  const popups = useStreamStore((state) => state.popups);
  const enabled = useStreamStore((state) => state.popupChatEnabled);
  if (!enabled || popups.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute bottom-20 left-4 z-20 flex max-w-[min(340px,80vw)] flex-col gap-1.5"
    >
      <AnimatePresence initial={false}>
        {popups.map((item) => (
          <motion.div
            key={item.id}
            layout
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: -16, scale: 0.95 }}
            transition={SPRING_BOUNCY}
            className="flex items-start gap-2 rounded-2xl border border-white/10 bg-black/70 px-3 py-2 text-white shadow-lg backdrop-blur-md"
          >
            <Avatar name={item.senderName} src={item.senderAvatar} className="mt-0.5 size-6 text-[9px]" />
            <div className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-semibold text-[#b8a9ff]" dir="auto">
                {item.senderName}
              </span>
              <p className="line-clamp-2 break-words text-xs leading-snug text-white/95" dir="auto">
                <EmojiText text={item.text} emojiSize={16} />
              </p>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Quick inline chat bar shown in Fullscreen mode so viewers can message without exiting fullscreen. */
function FullscreenQuickComposer({ room }: { room: Room }) {
  const send = useSend(room);
  const coarsePointer = useCoarsePointer();
  const [text, setText] = useState("");
  const inputRef = useRef<EmojiInputHandle>(null);

  const submitMessage = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    send({ text: trimmed });
    setText("");
    inputRef.current?.clear();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    submitMessage();
  };

  return (
    <form onSubmit={submit} className="flex w-56 items-end gap-1 rounded-[20px] border border-white/15 bg-black/55 p-1 pl-2.5 backdrop-blur-md sm:w-64">
      <EmojiInput
        ref={inputRef}
        value={text}
        onChange={setText}
        onSubmit={submitMessage}
        coarsePointer={coarsePointer}
        placeholder="Chat in stream…"
        placeholderClassName="top-1 text-xs leading-5 text-white/55"
        ariaLabel="Chat in stream"
        className="min-h-7 max-h-16 py-1 text-xs leading-5 text-white"
      />
      <button
        type="submit"
        disabled={!text.trim()}
        aria-label="Send message"
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-white disabled:opacity-40"
      >
        <Send className="size-3" aria-hidden="true" />
      </button>
    </form>
  );
}

export function StreamStage({ roomInfo }: { roomInfo: RoomInfo }) {
  const room = roomInfo.id;
  const mode = useStreamStore((state) => state.mode);
  const layout = useStreamStore((state) => state.layout);
  const activeStreamId = useStreamStore((state) => state.activeStreamId);
  const stream = useStreamStore((state) => state.streams.find((s) => s.id === state.activeStreamId));
  const localStream = useStreamStore((state) => state.localStream);
  const remoteStream = useStreamStore((state) => state.remoteStream);
  const connectionState = useStreamStore((state) => state.connectionState);
  const sideChatOpen = useStreamStore((state) => state.sideChatOpen);
  const popupChatEnabled = useStreamStore((state) => state.popupChatEnabled);
  const hasSystemAudio = useStreamStore((state) => state.hasSystemAudio);
  const hasMicAudio = useStreamStore((state) => state.hasMicAudio);
  const systemAudioMuted = useStreamStore((state) => state.systemAudioMuted);
  const micMuted = useStreamStore((state) => state.micMuted);
  const viewerVolume = useStreamStore((state) => state.viewerVolume);
  const viewerMuted = useStreamStore((state) => state.viewerMuted);
  const source = useStreamStore((state) => state.source);
  const facingMode = useStreamStore((state) => state.facingMode);

  const setLayout = useStreamStore((state) => state.setLayout);
  const setSideChatOpen = useStreamStore((state) => state.setSideChatOpen);
  const setPopupChatEnabled = useStreamStore((state) => state.setPopupChatEnabled);
  const setViewerVolume = useStreamStore((state) => state.setViewerVolume);
  const setViewerMuted = useStreamStore((state) => state.setViewerMuted);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const timer = useLiveTimer(stream?.startedAt);

  const isHosting = mode === "hosting";
  const mediaStream = isHosting ? localStream : remoteStream;
  const mirrorSelfPreview = isHosting && source === "camera" && facingMode === "user";

  // Bind live MediaStream to <video> cleanly across layout transitions
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== mediaStream) {
      video.srcObject = mediaStream;
    }
    video.muted = isHosting || viewerMuted;
    video.volume = isHosting ? 0 : viewerVolume;

    if (mediaStream) {
      void video
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => {
          // If browser blocks unmuted autoplay for viewer, start muted and show one-click unmute pill
          if (!isHosting) {
            video.muted = true;
            setAutoplayBlocked(true);
            void video.play().catch(() => undefined);
          }
        });
    }
  }, [mediaStream, isHosting, viewerMuted, viewerVolume, layout]);

  // Sync browser native fullscreen exit (Esc key) back to theater layout
  useEffect(() => {
    const onFsChange = () => {
      const inFs = document.fullscreenElement === stageRef.current;
      if (!inFs && useStreamStore.getState().layout === "fullscreen") {
        useStreamStore.getState().setLayout("theater");
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  if (mode === "idle" || !activeStreamId) return null;

  const enterFullscreen = async () => {
    setLayout("fullscreen");
    const el = stageRef.current;
    if (el && document.fullscreenElement !== el && typeof el.requestFullscreen === "function") {
      await el.requestFullscreen().catch(() => undefined);
    }
  };

  const exitFullscreen = async () => {
    if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
      await document.exitFullscreen().catch(() => undefined);
    }
    setLayout("theater");
  };

  const unmuteAutoplay = () => {
    const video = videoRef.current;
    setAutoplayBlocked(false);
    setViewerMuted(false);
    if (video) {
      video.muted = false;
      video.volume = viewerVolume || 1;
      void video.play().catch(() => undefined);
    }
  };

  const viewerCount = stream?.viewers.length ?? 0;

  // ── Shrunk Draggable Floating Mini-Player (Discord pop-out style) ─────────
  if (layout === "mini") {
    return (
      <motion.div
        drag
        dragMomentum={false}
        initial={{ opacity: 0, scale: 0.85, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.85 }}
        transition={SPRING_SNAPPY}
        className="group fixed bottom-20 right-4 z-40 aspect-video w-[min(336px,84vw)] cursor-grab overflow-hidden rounded-[18px] bg-[#0b0a10] shadow-lg ring-1 ring-white/15 active:cursor-grabbing"
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isHosting || viewerMuted}
          className={cn("size-full object-contain", mirrorSelfPreview && "-scale-x-100")}
        />

        {!mediaStream && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white">
            <Spinner className="size-5" />
            <span className="text-xs text-white/80">Connecting stream…</span>
          </div>
        )}

        {/* Top mini badge */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent px-2.5 pb-4 pt-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold text-white">
            <span className="size-1.5 animate-pulse rounded-full bg-white" /> LIVE · {timer}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium tabular-nums text-white/90">
            <Eye className="size-3" /> {viewerCount}
          </span>
        </div>

        {/* Bottom hover controls */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 to-transparent px-2.5 pb-2 pt-5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
          <span className="truncate text-xs font-medium text-white" dir="auto">
            {stream?.title || "Live stream"}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {isHosting && source === "camera" && (
              <button
                type="button"
                onClick={() => void streamEngine.switchCamera(room)}
                aria-label="Flip camera"
                className="flex size-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <SwitchCamera className="size-3.5" />
              </button>
            )}
            {!isHosting && (
              <button
                type="button"
                onClick={() => setViewerMuted(!viewerMuted)}
                aria-label={viewerMuted ? "Unmute stream" : "Mute stream"}
                className="flex size-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                {viewerMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setLayout("theater")}
              aria-label="Expand stream"
              className="flex size-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <Maximize2 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void (isHosting ? streamEngine.stopHosting(room) : streamEngine.leaveStream(room))}
              aria-label={isHosting ? "End stream" : "Leave stream"}
              className="flex size-7 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-500"
            >
              {isHosting ? <Square className="size-3 fill-current" /> : <PhoneOff className="size-3.5" />}
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  // ── Theater Mode (Split Video + Side Chat) & Fullscreen Mode (Pop-up Chat) ─
  const isFullscreen = layout === "fullscreen";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={SPRING_PANEL}
      className={cn(
        "z-40 flex gap-2.5",
        isFullscreen
          ? "fixed inset-0 bg-black p-0"
          : "absolute inset-0 bg-canvas/85 p-2.5 backdrop-blur-md",
      )}
    >
      {/* Main Video Stage */}
      <div
        ref={stageRef}
        className={cn(
          "group relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0a10] text-white",
          isFullscreen ? "rounded-none" : "rounded-[22px] border border-white/10 shadow-lg",
        )}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isHosting || viewerMuted}
          className={cn("size-full object-contain", mirrorSelfPreview && "-scale-x-100")}
        />

        {/* Connecting / waiting overlay */}
        {!mediaStream && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0b0a10]/90">
            <Spinner className="size-7 text-accent-text" />
            <div className="text-center">
              <p className="text-sm font-semibold text-white">
                {connectionState === "failed" ? "Connection interrupted" : "Connecting to live stream…"}
              </p>
              <p className="mt-0.5 text-xs text-white/65">
                {stream ? `Waiting for ${stream.hostName}'s video feed` : "Establishing peer-to-peer link"}
              </p>
            </div>
          </div>
        )}

        {/* Autoplay audio unmute helper */}
        {autoplayBlocked && !isHosting && (
          <button
            type="button"
            onClick={unmuteAutoplay}
            className="absolute left-1/2 top-16 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white shadow-lg transition-transform hover:scale-105"
          >
            <Volume2 className="size-4" aria-hidden="true" /> Click to unmute stream audio
          </button>
        )}

        {/* Top floating HUD bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-4 pb-8 pt-3">
          <div className="pointer-events-auto flex min-w-0 items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white shadow-sm">
              <span className="size-1.5 animate-pulse rounded-full bg-white" />
              LIVE
            </span>
            {stream && (
              <Avatar name={stream.hostName} src={stream.hostAvatarUrl} className="size-8 ring-1 ring-white/20" />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white" dir="auto">
                {stream?.title || "Live stream"}
              </p>
              <p className="truncate text-xs text-white/70">
                {isHosting ? "You are streaming" : stream ? `${stream.hostName}` : "Live"} · {timer}
              </p>
            </div>
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-medium tabular-nums text-white/90 backdrop-blur-md">
              <Eye className="size-3.5 text-white/75" aria-hidden="true" />
              {viewerCount} watching
            </span>
            {!isFullscreen && (
              <IconButton
                label="Shrink to mini window"
                size="icon-sm"
                onClick={() => setLayout("mini")}
                className="bg-black/45 text-white hover:bg-white/15 hover:text-white"
              >
                <Minimize2 aria-hidden="true" />
              </IconButton>
            )}
          </div>
        </div>

        {/* Floating Pop-Up Chat Overlay (Fullscreen OR when Side Chat is collapsed) */}
        {(isFullscreen || !sideChatOpen) && <FloatingChatPopups />}

        {/* Bottom Floating Control Dock */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-3.5 pt-8">
          {/* Left: Audio / Source controls */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {isHosting ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void (source === "camera"
                      ? streamEngine.switchCamera(room)
                      : streamEngine.switchSource(room))
                  }
                  aria-label={source === "camera" ? "Flip camera" : "Switch screen"}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-3 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-white/25"
                >
                  {source === "camera" ? (
                    <>
                      <SwitchCamera className="size-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Flip camera</span>
                    </>
                  ) : (
                    <>
                      <MonitorUp className="size-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Switch screen</span>
                    </>
                  )}
                </button>
                {hasSystemAudio && (
                  <IconButton
                    label={systemAudioMuted ? "Unmute screen audio" : "Mute screen audio"}
                    size="icon"
                    onClick={() => void streamEngine.toggleSystemAudio(room)}
                    className={cn(
                      "backdrop-blur-md",
                      systemAudioMuted
                        ? "bg-rose-600/80 text-white hover:bg-rose-600"
                        : "bg-white/15 text-white hover:bg-white/25 hover:text-white",
                    )}
                  >
                    {systemAudioMuted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
                  </IconButton>
                )}
                <IconButton
                  label={hasMicAudio && !micMuted ? "Mute microphone" : "Enable / unmute microphone"}
                  size="icon"
                  onClick={() => void streamEngine.toggleMic(room)}
                  className={cn(
                    "backdrop-blur-md",
                    hasMicAudio && !micMuted
                      ? "bg-accent text-white hover:bg-accent-hover"
                      : "bg-white/15 text-white hover:bg-white/25 hover:text-white",
                  )}
                >
                  {hasMicAudio && !micMuted ? <Mic aria-hidden="true" /> : <MicOff aria-hidden="true" />}
                </IconButton>
              </>
            ) : (
              <div className="flex items-center gap-2 rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => {
                    setAutoplayBlocked(false);
                    setViewerMuted(!viewerMuted);
                  }}
                  aria-label={viewerMuted ? "Unmute" : "Mute"}
                  className="flex size-7 items-center justify-center rounded-full text-white hover:bg-white/15"
                >
                  {viewerMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={viewerMuted ? 0 : viewerVolume}
                  onChange={(e) => {
                    setAutoplayBlocked(false);
                    setViewerVolume(Number(e.target.value));
                  }}
                  aria-label="Stream volume"
                  className="w-20 cursor-pointer accent-[var(--accent)]"
                />
              </div>
            )}
          </div>

          {/* Center (Fullscreen only): Quick chat bar */}
          {isFullscreen && (
            <div className="pointer-events-auto">
              <FullscreenQuickComposer room={room} />
            </div>
          )}

          {/* Right: Pop-up toggle, Side Chat toggle, Shrink, Fullscreen, Leave/End */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {(isFullscreen || !sideChatOpen) && (
              <IconButton
                label={popupChatEnabled ? "Hide pop-up messages" : "Show pop-up messages"}
                size="icon"
                onClick={() => setPopupChatEnabled(!popupChatEnabled)}
                className={cn(
                  "backdrop-blur-md",
                  popupChatEnabled
                    ? "bg-accent text-white hover:bg-accent-hover"
                    : "bg-white/15 text-white hover:bg-white/25 hover:text-white",
                )}
              >
                {popupChatEnabled ? <MessageSquare aria-hidden="true" /> : <MessageSquareOff aria-hidden="true" />}
              </IconButton>
            )}

            {!isFullscreen && (
              <IconButton
                label={sideChatOpen ? "Hide side chat (show pop-up messages)" : "Show chat beside stream"}
                size="icon"
                onClick={() => setSideChatOpen(!sideChatOpen)}
                className="hidden bg-white/15 text-white backdrop-blur-md hover:bg-white/25 hover:text-white lg:inline-flex"
              >
                {sideChatOpen ? <PanelRightClose aria-hidden="true" /> : <PanelRightOpen aria-hidden="true" />}
              </IconButton>
            )}

            <IconButton
              label="Shrink to mini window"
              size="icon"
              onClick={() => {
                if (isFullscreen) void exitFullscreen().then(() => setLayout("mini"));
                else setLayout("mini");
              }}
              className="bg-white/15 text-white backdrop-blur-md hover:bg-white/25 hover:text-white"
            >
              <Minimize2 aria-hidden="true" />
            </IconButton>

            <IconButton
              label={isFullscreen ? "Exit full screen" : "Full screen"}
              size="icon"
              onClick={() => void (isFullscreen ? exitFullscreen() : enterFullscreen())}
              className="bg-white/15 text-white backdrop-blur-md hover:bg-white/25 hover:text-white"
            >
              <Maximize2 aria-hidden="true" />
            </IconButton>

            <button
              type="button"
              onClick={() => {
                if (isFullscreen) void exitFullscreen();
                void (isHosting ? streamEngine.stopHosting(room) : streamEngine.leaveStream(room));
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-rose-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-rose-500"
            >
              {isHosting ? (
                <>
                  <Square className="size-3 fill-current" aria-hidden="true" /> End stream
                </>
              ) : (
                <>
                  <PhoneOff className="size-3.5" aria-hidden="true" /> Leave
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Live Side Chat in Theater Mode */}
      {!isFullscreen && (
        <AnimatePresence initial={false}>
          {sideChatOpen && (
            <motion.div
              key="side-chat"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: "auto", opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={SPRING_PANEL}
              className="hidden h-full shrink-0 overflow-hidden lg:block"
            >
              <StreamSideChat room={room} roomTitle={roomInfo.title} />
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </motion.div>
  );
}
