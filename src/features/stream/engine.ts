"use client";

import { sileo } from "sileo";
import type { LiveStreamInfo, Room, StreamSignalPayload } from "@/shared/chat";
import { ApiError, streamApi } from "@/features/chat/api";
import {
  useStreamStore,
  type CameraFacingMode,
  type StreamQuality,
  type StreamSource,
} from "./store";

export interface StreamCapabilities {
  isSecureContext: boolean;
  canShareScreen: boolean;
  canShareCamera: boolean;
  canUseMic: boolean;
}

export function getStreamCapabilities(): StreamCapabilities {
  if (typeof window === "undefined") {
    return { isSecureContext: true, canShareScreen: false, canShareCamera: false, canUseMic: false };
  }
  const isSecure = Boolean(window.isSecureContext);
  const md = navigator.mediaDevices;
  return {
    isSecureContext: isSecure,
    canShareScreen: isSecure && typeof md?.getDisplayMedia === "function",
    canShareCamera: isSecure && typeof md?.getUserMedia === "function",
    canUseMic: isSecure && typeof md?.getUserMedia === "function",
  };
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

function getRtcConfig(): RTCConfiguration {
  const custom = process.env.NEXT_PUBLIC_ICE_SERVERS;
  if (custom) {
    try {
      const parsed = JSON.parse(custom);
      if (Array.isArray(parsed) && parsed.length > 0) return { iceServers: parsed };
    } catch {
      // fall back to STUN defaults
    }
  }
  return { iceServers: DEFAULT_ICE_SERVERS };
}

function qualityConstraints(quality: StreamQuality): MediaTrackConstraints {
  if (quality === "720p30") {
    return { width: { ideal: 1280, max: 1280 }, height: { ideal: 720, max: 720 }, frameRate: { ideal: 30, max: 30 } };
  }
  return { width: { ideal: 1920, max: 1920 }, height: { ideal: 1080, max: 1080 }, frameRate: { ideal: 60, max: 60 } };
}

function cameraQualityConstraints(
  quality: StreamQuality,
  facingMode: CameraFacingMode,
): MediaTrackConstraints {
  if (quality === "720p30") {
    return {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30 },
      facingMode: { ideal: facingMode },
    };
  }
  return {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 30, max: 60 },
    facingMode: { ideal: facingMode },
  };
}

function maxBitrateFor(quality: StreamQuality): number {
  return quality === "720p30" ? 2_500_000 : 5_000_000;
}

/**
 * Singleton WebRTC streaming controller so screen/audio streams stay uninterrupted
 * across React re-renders, theater/fullscreen/mini switches, and side-chat toggles.
 */
class StreamEngine {
  private hostPcs = new Map<string, RTCPeerConnection>();
  private viewerPc: RTCPeerConnection | null = null;
  private hostPeerIdOfWatched: string | null = null;
  private iceBuffers = new Map<string, RTCIceCandidateInit[]>();

  private displayStream: MediaStream | null = null;
  private micStream: MediaStream | null = null;
  private outboundStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private systemGain: GainNode | null = null;
  private micGain: GainNode | null = null;
  private audioDest: MediaStreamAudioDestinationNode | null = null;

  private rebuildOutboundAudio() {
    const sysTracks = this.displayStream?.getAudioTracks() ?? [];
    const micTracks = this.micStream?.getAudioTracks() ?? [];

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
      this.systemGain = null;
      this.micGain = null;
      this.audioDest = null;
    }

    const state = useStreamStore.getState();

    if (sysTracks.length === 0 && micTracks.length === 0) {
      return null;
    }

    // Use native tracks directly when only one audio source exists — preserves
    // mobile hardware echo cancellation and avoids iOS AudioContext suspension.
    if (sysTracks.length > 0 && micTracks.length === 0) {
      sysTracks[0].enabled = !state.systemAudioMuted;
      return sysTracks[0];
    }
    if (micTracks.length > 0 && sysTracks.length === 0) {
      micTracks[0].enabled = !state.micMuted;
      return micTracks[0];
    }

    const ctx = new AudioContext();
    void ctx.resume().catch(() => undefined);
    const dest = ctx.createMediaStreamDestination();
    this.audioCtx = ctx;
    this.audioDest = dest;

    const sysSrc = ctx.createMediaStreamSource(new MediaStream([sysTracks[0]]));
    const sysGain = ctx.createGain();
    sysGain.gain.value = state.systemAudioMuted ? 0 : 1;
    sysSrc.connect(sysGain).connect(dest);
    this.systemGain = sysGain;

    const micSrc = ctx.createMediaStreamSource(new MediaStream([micTracks[0]]));
    const micGain = ctx.createGain();
    micGain.gain.value = state.micMuted ? 0 : 1;
    micSrc.connect(micGain).connect(dest);
    this.micGain = micGain;

    return dest.stream.getAudioTracks()[0] ?? null;
  }

  private async captureDisplay(quality: StreamQuality, includeSystemAudio: boolean): Promise<MediaStream> {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      throw new Error("Live streaming requires a secure HTTPS connection.");
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error("Screen sharing isn't available in mobile browsers. Use Live Camera instead.");
    }
    try {
      return await navigator.mediaDevices.getDisplayMedia({
        video: qualityConstraints(quality),
        audio: includeSystemAudio
          ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
          : false,
      });
    } catch (error) {
      const err = error as DOMException;
      if (err.name === "NotAllowedError" || err.name === "AbortError") {
        throw new Error("Screen sharing was cancelled");
      }
      // Retry with simple constraints if browser rejected ideal constraints
      return navigator.mediaDevices.getDisplayMedia({ video: true, audio: includeSystemAudio });
    }
  }

  private async captureCamera(
    quality: StreamQuality,
    facingMode: CameraFacingMode,
    includeMic: boolean,
  ): Promise<MediaStream> {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      throw new Error("Live streaming requires a secure HTTPS connection.");
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera streaming is not supported in this browser.");
    }

    const audioConstraints: boolean | MediaTrackConstraints = includeMic
      ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      : false;

    const attempts: MediaStreamConstraints[] = [
      { video: cameraQualityConstraints(quality, facingMode), audio: audioConstraints },
      { video: { facingMode }, audio: audioConstraints },
      { video: true, audio: audioConstraints },
    ];

    let lastError: unknown = null;
    for (const constraints of attempts) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (error) {
        lastError = error;
        const name = (error as DOMException)?.name;
        if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
          throw new Error("Camera or microphone permission was denied. Allow access in your browser settings and try again.");
        }
        if (name === "NotReadableError" || name === "TrackStartError") {
          throw new Error("Your camera is currently being used by another app.");
        }
        if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          throw new Error("No camera was found on this device.");
        }
      }
    }

    throw new Error((lastError as Error)?.message || "Couldn't access camera.");
  }

  async startHosting({
    room,
    title,
    source = "screen",
    facingMode = "user",
    includeSystemAudio,
    includeMic,
    quality,
  }: {
    room: Room;
    title: string;
    source?: StreamSource;
    facingMode?: CameraFacingMode;
    includeSystemAudio: boolean;
    includeMic: boolean;
    quality: StreamQuality;
  }): Promise<boolean> {
    const store = useStreamStore.getState();
    const peerId = store.peerId;
    if (!peerId) {
      sileo.error({ title: "Still connecting to room", description: "Wait a moment and try again." });
      return false;
    }

    // Stop any previous watching or hosting session first.
    await this.leaveOrStop(room);

    // Ensure fresh unmuted audio state before building outbound tracks.
    useStreamStore.getState().patch({ systemAudioMuted: false, micMuted: false });

    let display: MediaStream;
    let mic: MediaStream | null = null;

    if (source === "camera") {
      try {
        let captured: MediaStream;
        try {
          captured = await this.captureCamera(quality, facingMode, includeMic);
        } catch (firstErr) {
          // If device has a camera but no microphone, retry video-only cleanly
          if (includeMic && (firstErr as Error).message === "No camera was found on this device.") {
            captured = await this.captureCamera(quality, facingMode, false);
            sileo.info({ title: "Microphone unavailable", description: "Streaming camera without microphone audio." });
          } else {
            throw firstErr;
          }
        }
        const camVideoTracks = captured.getVideoTracks();
        const camAudioTracks = captured.getAudioTracks();
        display = new MediaStream(camVideoTracks);
        mic = camAudioTracks.length > 0 ? new MediaStream(camAudioTracks) : null;
      } catch (error) {
        sileo.error({ title: "Couldn't start camera stream", description: (error as Error).message });
        return false;
      }
    } else {
      try {
        display = await this.captureDisplay(quality, includeSystemAudio);
      } catch (error) {
        const msg = (error as Error).message;
        if (msg !== "Screen sharing was cancelled") {
          sileo.error({ title: "Couldn't start screen share", description: msg });
        }
        return false;
      }

      if (includeMic && navigator.mediaDevices?.getUserMedia) {
        try {
          mic = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
        } catch {
          sileo.info({ title: "Microphone unavailable", description: "Streaming screen without microphone audio." });
        }
      }
    }

    this.displayStream = display;
    this.micStream = mic;

    const videoTrack = display.getVideoTracks()[0];
    if (!videoTrack) {
      this.cleanupMedia();
      sileo.error({ title: "No video track captured" });
      return false;
    }

    if ("contentHint" in videoTrack) {
      try {
        videoTrack.contentHint = source === "camera" || quality === "1080p60" ? "motion" : "detail";
      } catch {
        // ignore unsupported contentHint
      }
    }

    const mixedAudio = this.rebuildOutboundAudio();
    const outbound = new MediaStream([videoTrack, ...(mixedAudio ? [mixedAudio] : [])]);
    this.outboundStream = outbound;

    const hasSystemAudio = source === "screen" && display.getAudioTracks().length > 0;
    const hasMicAudio = (mic?.getAudioTracks().length ?? 0) > 0;
    const hasAudio = hasSystemAudio || hasMicAudio;

    try {
      const { stream } = await streamApi.start(room, { peerId, title, hasAudio });

      useStreamStore.getState().patch({
        mode: "hosting",
        activeStreamId: stream.id,
        layout: "theater",
        connectionState: "connected",
        localStream: new MediaStream([videoTrack]), // local preview muted so host never hears echo
        remoteStream: null,
        hasSystemAudio,
        hasMicAudio,
        systemAudioMuted: false,
        micMuted: false,
        quality,
        source,
        facingMode,
      });

      videoTrack.onended = () => {
        if (useStreamStore.getState().activeStreamId === stream.id) {
          void this.stopHosting(room);
        }
      };

      sileo.success({ title: "You are live!", description: "Everyone in the chat can join your stream." });
      return true;
    } catch (error) {
      this.cleanupMedia();
      sileo.error({
        title: "Couldn't publish live stream",
        description: error instanceof ApiError ? error.message : (error as Error).message,
      });
      return false;
    }
  }

  async switchCamera(room: Room) {
    const state = useStreamStore.getState();
    if (state.mode !== "hosting" || !state.activeStreamId || state.source !== "camera") return;

    const prevFacing = state.facingMode;
    const nextFacing: CameraFacingMode = prevFacing === "user" ? "environment" : "user";

    // Mobile hardware locks one physical sensor at a time — stop current video track first
    // while leaving this.micStream active so voice audio continues uninterrupted.
    this.displayStream?.getVideoTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });

    let nextCam: MediaStream;
    let resolvedFacing: CameraFacingMode = nextFacing;
    try {
      nextCam = await this.captureCamera(state.quality, nextFacing, false);
    } catch {
      try {
        nextCam = await this.captureCamera(state.quality, prevFacing, false);
        resolvedFacing = prevFacing;
        sileo.info({ title: "Only one camera available on this device" });
      } catch (err) {
        sileo.error({ title: "Couldn't switch camera", description: (err as Error).message });
        void this.stopHosting(room);
        return;
      }
    }

    const nextVideo = nextCam.getVideoTracks()[0];
    if (!nextVideo) {
      nextCam.getTracks().forEach((t) => t.stop());
      return;
    }

    if ("contentHint" in nextVideo) {
      try {
        nextVideo.contentHint = "motion";
      } catch {
        // ignore
      }
    }

    this.displayStream = nextCam;
    const currentAudio = this.outboundStream?.getAudioTracks()[0] ?? this.rebuildOutboundAudio();
    this.outboundStream = new MediaStream([nextVideo, ...(currentAudio ? [currentAudio] : [])]);

    for (const pc of this.hostPcs.values()) {
      const videoSender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (videoSender) await videoSender.replaceTrack(nextVideo).catch(() => undefined);
    }

    const streamId = state.activeStreamId;
    nextVideo.onended = () => {
      if (useStreamStore.getState().activeStreamId === streamId) {
        void this.stopHosting(room);
      }
    };

    useStreamStore.getState().patch({
      localStream: new MediaStream([nextVideo]),
      facingMode: resolvedFacing,
    });
  }

  async switchSource(room: Room) {
    const state = useStreamStore.getState();
    if (state.mode !== "hosting" || !state.activeStreamId) return;
    if (state.source === "camera") {
      await this.switchCamera(room);
      return;
    }

    let nextDisplay: MediaStream;
    try {
      nextDisplay = await this.captureDisplay(state.quality, true);
    } catch {
      return;
    }

    const nextVideo = nextDisplay.getVideoTracks()[0];
    if (!nextVideo) {
      nextDisplay.getTracks().forEach((t) => t.stop());
      return;
    }

    // Stop previous display tracks
    this.displayStream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.displayStream = nextDisplay;

    useStreamStore.getState().patch({ systemAudioMuted: false });
    const nextAudio = this.rebuildOutboundAudio();
    const outbound = new MediaStream([nextVideo, ...(nextAudio ? [nextAudio] : [])]);
    this.outboundStream = outbound;

    const hasSystemAudio = nextDisplay.getAudioTracks().length > 0;
    const hasAudio = hasSystemAudio || state.hasMicAudio;
    const myPeerId = useStreamStore.getState().peerId;
    const streamId = state.activeStreamId;

    // Hot-swap video & audio tracks on every active viewer connection!
    for (const [viewerPeerId, pc] of this.hostPcs.entries()) {
      const senders = pc.getSenders();
      const videoSender = senders.find((s) => s.track?.kind === "video");
      if (videoSender) await videoSender.replaceTrack(nextVideo).catch(() => undefined);
      const audioSender = senders.find((s) => s.track?.kind === "audio");
      if (audioSender && nextAudio) {
        await audioSender.replaceTrack(nextAudio).catch(() => undefined);
      } else if (!audioSender && nextAudio && myPeerId) {
        await this.createOfferForViewer(room, streamId, myPeerId, viewerPeerId);
      }
    }

    nextVideo.onended = () => {
      if (useStreamStore.getState().activeStreamId === streamId) {
        void this.stopHosting(room);
      }
    };

    useStreamStore.getState().patch({
      localStream: new MediaStream([nextVideo]),
      hasSystemAudio,
      systemAudioMuted: false,
    });
    void streamApi.update(room, { streamId, hasAudio }).catch(() => undefined);
    sileo.success({ title: "Switched screen source" });
  }

  async toggleSystemAudio(room: Room) {
    const state = useStreamStore.getState();
    if (state.mode !== "hosting" || !state.hasSystemAudio) return;
    const nextMuted = !state.systemAudioMuted;
    if (this.systemGain) {
      this.systemGain.gain.value = nextMuted ? 0 : 1;
    } else {
      this.displayStream?.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    useStreamStore.getState().patch({ systemAudioMuted: nextMuted });
    if (state.activeStreamId) {
      const hasAudio = (!nextMuted && state.hasSystemAudio) || (!state.micMuted && state.hasMicAudio);
      void streamApi.update(room, { streamId: state.activeStreamId, hasAudio }).catch(() => undefined);
    }
  }

  async toggleMic(room: Room) {
    const state = useStreamStore.getState();
    if (state.mode !== "hosting" || !state.activeStreamId) return;

    if (!state.hasMicAudio) {
      try {
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        this.micStream = mic;
        useStreamStore.getState().patch({ hasMicAudio: true, micMuted: false });
        const mixedAudio = this.rebuildOutboundAudio();
        const videoTrack = this.displayStream?.getVideoTracks()[0];
        if (videoTrack) {
          this.outboundStream = new MediaStream([videoTrack, ...(mixedAudio ? [mixedAudio] : [])]);
        }
        if (mixedAudio) {
          const myPeerId = useStreamStore.getState().peerId;
          for (const [viewerPeerId, pc] of this.hostPcs.entries()) {
            const audioSender = pc.getSenders().find((s) => s.track?.kind === "audio");
            if (audioSender) {
              await audioSender.replaceTrack(mixedAudio).catch(() => undefined);
            } else if (myPeerId) {
              await this.createOfferForViewer(room, state.activeStreamId, myPeerId, viewerPeerId);
            }
          }
        }
        void streamApi.update(room, { streamId: state.activeStreamId, hasAudio: true }).catch(() => undefined);
        sileo.success({ title: "Microphone enabled" });
      } catch {
        sileo.error({ title: "Microphone access denied" });
      }
      return;
    }

    const nextMuted = !state.micMuted;
    if (this.micGain) {
      this.micGain.gain.value = nextMuted ? 0 : 1;
    } else {
      this.micStream?.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    useStreamStore.getState().patch({ micMuted: nextMuted });
    const hasAudio = (!state.systemAudioMuted && state.hasSystemAudio) || (!nextMuted && state.hasMicAudio);
    void streamApi.update(room, { streamId: state.activeStreamId, hasAudio }).catch(() => undefined);
  }

  async joinStream(room: Room, stream: LiveStreamInfo) {
    const store = useStreamStore.getState();
    if (!store.peerId) {
      sileo.error({ title: "Still connecting to room", description: "Try joining again in a second." });
      return;
    }
    if (store.mode === "hosting" && store.activeStreamId === stream.id) {
      store.setLayout("theater");
      return;
    }
    if (store.mode === "watching" && store.activeStreamId === stream.id) {
      store.setLayout("theater");
      return;
    }

    await this.leaveOrStop(room);

    this.hostPeerIdOfWatched = stream.hostPeerId;
    useStreamStore.getState().patch({
      mode: "watching",
      activeStreamId: stream.id,
      layout: "theater",
      connectionState: "connecting",
      remoteStream: null,
      localStream: null,
    });

    try {
      await streamApi.join(room, stream.id, store.peerId);
    } catch (error) {
      this.cleanupViewer();
      useStreamStore.getState().resetSession();
      sileo.error({
        title: "Couldn't join stream",
        description: error instanceof ApiError ? error.message : (error as Error).message,
      });
    }
  }

  async stopHosting(room: Room) {
    const state = useStreamStore.getState();
    const streamId = state.activeStreamId;
    this.cleanupHostPcs();
    this.cleanupMedia();
    useStreamStore.getState().resetSession();

    if (streamId) {
      await streamApi.stop(room, streamId).catch(() => undefined);
    }
  }

  async leaveStream(room: Room) {
    const state = useStreamStore.getState();
    const streamId = state.activeStreamId;
    const peerId = state.peerId;
    this.cleanupViewer();
    useStreamStore.getState().resetSession();

    if (streamId && peerId) {
      await streamApi.leave(room, streamId, peerId);
    }
  }

  async leaveOrStop(room: Room) {
    const mode = useStreamStore.getState().mode;
    if (mode === "hosting") await this.stopHosting(room);
    else if (mode === "watching") await this.leaveStream(room);
  }

  /** Called when SSE receives updated `streams` list for the room. */
  syncRoomStreams(room: Room, streams: LiveStreamInfo[]) {
    const state = useStreamStore.getState();
    state.setStreams(streams);

    if (state.activeStreamId && !streams.some((s) => s.id === state.activeStreamId)) {
      if (state.mode === "watching") {
        this.cleanupViewer();
        state.resetSession();
        sileo.info({ title: "Stream ended" });
      } else if (state.mode === "hosting") {
        this.cleanupHostPcs();
        this.cleanupMedia();
        state.resetSession();
        sileo.info({ title: "Your stream was ended" });
      }
    }
  }

  /** Handles targeted WebRTC signaling payloads arriving over SSE. */
  async handleSignal(
    room: Room,
    streamId: string,
    fromPeerId: string,
    signal: StreamSignalPayload,
  ) {
    const state = useStreamStore.getState();
    const myPeerId = state.peerId;
    if (!myPeerId || state.activeStreamId !== streamId) return;

    if (state.mode === "hosting") {
      if (signal.kind === "viewer-join") {
        await this.createOfferForViewer(room, streamId, myPeerId, fromPeerId);
      } else if (signal.kind === "viewer-leave") {
        this.closeHostPeer(fromPeerId);
      } else if (signal.kind === "answer") {
        const pc = this.hostPcs.get(fromPeerId);
        if (pc && pc.signalingState === "have-local-offer") {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp)).catch(() => undefined);
          await this.flushIce(fromPeerId, pc);
        }
      } else if (signal.kind === "ice") {
        const pc = this.hostPcs.get(fromPeerId);
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => undefined);
        } else {
          this.bufferIce(fromPeerId, signal.candidate);
        }
      }
      return;
    }

    if (state.mode === "watching") {
      if (signal.kind === "offer") {
        await this.handleOfferFromHost(room, streamId, myPeerId, fromPeerId, signal.sdp);
      } else if (signal.kind === "ice") {
        const pc = this.viewerPc;
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => undefined);
        } else {
          this.bufferIce(fromPeerId, signal.candidate);
        }
      }
    }
  }

  private async createOfferForViewer(room: Room, streamId: string, hostPeerId: string, viewerPeerId: string) {
    if (!this.outboundStream) return;
    this.closeHostPeer(viewerPeerId);

    const pc = new RTCPeerConnection(getRtcConfig());
    this.hostPcs.set(viewerPeerId, pc);

    const quality = useStreamStore.getState().quality;
    for (const track of this.outboundStream.getTracks()) {
      const sender = pc.addTrack(track, this.outboundStream);
      if (track.kind === "video") {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
        params.encodings[0].maxBitrate = maxBitrateFor(quality);
        void sender.setParameters(params).catch(() => undefined);
      }
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const json = event.candidate.toJSON();
      void streamApi
        .signal(room, {
          streamId,
          fromPeerId: hostPeerId,
          toPeerId: viewerPeerId,
          signal: { kind: "ice", candidate: json },
        })
        .catch(() => undefined);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        this.closeHostPeer(viewerPeerId);
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await streamApi.signal(room, {
        streamId,
        fromPeerId: hostPeerId,
        toPeerId: viewerPeerId,
        signal: { kind: "offer", sdp: { type: "offer", sdp: offer.sdp } },
      });
    } catch {
      this.closeHostPeer(viewerPeerId);
    }
  }

  private async handleOfferFromHost(
    room: Room,
    streamId: string,
    viewerPeerId: string,
    hostPeerId: string,
    sdp: { type: "offer"; sdp?: string },
  ) {
    this.cleanupViewer();
    this.hostPeerIdOfWatched = hostPeerId;

    const pc = new RTCPeerConnection(getRtcConfig());
    this.viewerPc = pc;
    const remote = new MediaStream();

    pc.ontrack = (event) => {
      const incoming = event.streams[0];
      if (incoming) {
        useStreamStore.getState().patch({ remoteStream: incoming, connectionState: "connected" });
      } else {
        remote.addTrack(event.track);
        useStreamStore.getState().patch({ remoteStream: new MediaStream(remote.getTracks()), connectionState: "connected" });
      }
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const json = event.candidate.toJSON();
      void streamApi
        .signal(room, {
          streamId,
          fromPeerId: viewerPeerId,
          toPeerId: hostPeerId,
          signal: { kind: "ice", candidate: json },
        })
        .catch(() => undefined);
    };

    pc.onconnectionstatechange = () => {
      if (this.viewerPc !== pc) return;
      if (pc.connectionState === "connected") {
        useStreamStore.getState().patch({ connectionState: "connected" });
      } else if (pc.connectionState === "failed") {
        useStreamStore.getState().patch({ connectionState: "failed" });
      }
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await this.flushIce(hostPeerId, pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await streamApi.signal(room, {
        streamId,
        fromPeerId: viewerPeerId,
        toPeerId: hostPeerId,
        signal: { kind: "answer", sdp: { type: "answer", sdp: answer.sdp } },
      });
    } catch {
      useStreamStore.getState().patch({ connectionState: "failed" });
    }
  }

  private bufferIce(peerKey: string, candidate: RTCIceCandidateInit) {
    const list = this.iceBuffers.get(peerKey) ?? [];
    list.push(candidate);
    this.iceBuffers.set(peerKey, list);
  }

  private async flushIce(peerKey: string, pc: RTCPeerConnection) {
    const list = this.iceBuffers.get(peerKey);
    if (!list || list.length === 0) return;
    this.iceBuffers.delete(peerKey);
    for (const candidate of list) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
    }
  }

  private closeHostPeer(viewerPeerId: string) {
    const pc = this.hostPcs.get(viewerPeerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
      this.hostPcs.delete(viewerPeerId);
    }
    this.iceBuffers.delete(viewerPeerId);
  }

  private cleanupHostPcs() {
    for (const peerId of [...this.hostPcs.keys()]) {
      this.closeHostPeer(peerId);
    }
  }

  private cleanupViewer() {
    if (this.viewerPc) {
      this.viewerPc.ontrack = null;
      this.viewerPc.onicecandidate = null;
      this.viewerPc.onconnectionstatechange = null;
      this.viewerPc.close();
      this.viewerPc = null;
    }
    if (this.hostPeerIdOfWatched) {
      this.iceBuffers.delete(this.hostPeerIdOfWatched);
      this.hostPeerIdOfWatched = null;
    }
  }

  private cleanupMedia() {
    this.displayStream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.outboundStream?.getTracks().forEach((t) => t.stop());
    this.displayStream = null;
    this.micStream = null;
    this.outboundStream = null;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
      this.systemGain = null;
      this.micGain = null;
      this.audioDest = null;
    }
  }
}

export const streamEngine = new StreamEngine();
