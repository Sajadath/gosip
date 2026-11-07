import { ArrowLeft, MonitorPlay } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Streams" };

export default function StreamsPage() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/3 h-96 w-96 -translate-x-1/2 -translate-y-1/2 animate-aurora rounded-full bg-violet-500/20 blur-[120px]" />
      <div className="relative">
        <span className="mx-auto mb-6 flex size-16 items-center justify-center rounded-3xl bg-elevated ring-1 ring-line-strong">
          <MonitorPlay className="size-7 text-accent" />
        </span>
        <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-accent-ink">
          Coming soon
        </span>
        <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">Stream your screen</h1>
        <p className="mx-auto mt-3 max-w-sm text-muted">
          Share your screen live with everyone in the room, peer-to-peer. We&apos;re putting the final touches on it.
        </p>
        <Link href="/" className={buttonClass({ size: "lg", className: "mt-8" })}>
          <ArrowLeft className="size-4" /> Back home
        </Link>
      </div>
    </main>
  );
}

// import React, { useEffect, useRef, useState } from "react";
// import Button from "@/components/ui/buttons/Button";
// import { RiArrowLeftLine } from "react-icons/ri";
// import Link from "next/link";

// type StreamInfo = { id: string; name: string; isStreaming: boolean };

// export default function StreamPage() {
//   const comingSoon = true;

//   const [userName, setUserName] = useState<string | null>(null);
//   const [clientId, setClientId] = useState<string | null>(null);
//   const [streams, setStreams] = useState<StreamInfo[]>([]);
//   const [isStreaming, setIsStreaming] = useState(false);
//   const [watching, setWatching] = useState<string | null>(null);
//   const eventSourceRef = useRef<EventSource | null>(null);
//   const localStreamRef = useRef<MediaStream | null>(null);
//   const remoteStreamRef = useRef<MediaStream | null>(null);
//   const localVideoRef = useRef<HTMLVideoElement | null>(null);
//   const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
//   const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
//   // Buffer ICE candidates that arrive before a PeerConnection is created
//   const candidateBufferRef = useRef<Map<string, RTCIceCandidateInit[]>>(
//     new Map(),
//   );
//   // Basic RTC configuration using a public STUN server; add TURN for production
//   const rtcConfig: RTCConfiguration = {
//     iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }],
//   };

//   // read name and persistent id
//   useEffect(() => {
//     const name =
//       typeof window !== "undefined" ? localStorage.getItem("userName") : null;
//     setUserName(name);

//     let id =
//       typeof window !== "undefined" ? localStorage.getItem("clientId") : null;
//     if (!id && typeof window !== "undefined") {
//       id = String(Math.random()).slice(2);
//       localStorage.setItem("clientId", id);
//     }
//     setClientId(id);
//   }, []);

//   // connect SSE and handle events
//   useEffect(() => {
//     if (!clientId) return;

//     const es = new EventSource(`/api/streams/events?clientId=${clientId}`);
//     eventSourceRef.current = es;

//     es.onmessage = (ev) => {
//       try {
//         const data = JSON.parse(ev.data);
//         handleSignal(data);
//       } catch (err) {
//         // ignore non-json messages
//         try {
//           const parsed = JSON.parse(ev.data.replace(/^data:\s*/, ""));
//           handleSignal(parsed);
//         } catch (e) {
//           // ignore
//         }
//       }
//     };

//     es.onerror = () => {
//       // reconnect is handled by EventSource automatically in browsers
//     };

//     return () => {
//       es.close();
//       eventSourceRef.current = null;
//     };
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [clientId]);

//   function updateStreams(updater: (prev: StreamInfo[]) => StreamInfo[] | null) {
//     setStreams((prev) => {
//       const next = updater(prev);
//       return next ?? prev;
//     });
//   }

//   async function postMessage(payload: unknown) {
//     try {
//       await fetch(`/api/streams/send`, {
//         method: "POST",
//         headers: { "content-type": "application/json" },
//         body: JSON.stringify(payload),
//       });
//     } catch (err) {
//       console.error("send error", err);
//     }
//   }

//   async function startStreaming() {
//     if (!clientId) return;
//     try {
//       const s = await (navigator.mediaDevices as any).getDisplayMedia({
//         video: true,
//         audio: true,
//       });
//       localStreamRef.current = s as MediaStream;
//       setIsStreaming(true);

//       // notify others
//       await postMessage({
//         type: "stream-start",
//         from: clientId,
//         name: userName || "",
//       });

//       // When someone requests join, we'll create a PC for them (handled in handleSignal)

//       if (localVideoRef.current) {
//         localVideoRef.current.srcObject = s;
//         localVideoRef.current.muted = true;
//         localVideoRef.current.play().catch(() => {});
//       }

//       // when local stream ends by user action, stop streaming
//       const stopAll = () => stopStreaming();
//       s.getTracks().forEach((t) => (t.onended = stopAll));
//     } catch (err) {
//       console.error("getDisplayMedia failed", err);
//     }
//   }

//   async function stopStreaming() {
//     if (!clientId) return;
//     try {
//       // close all peer connections for viewers
//       for (const pc of pcsRef.current.values()) {
//         try {
//           pc.close();
//         } catch {}
//       }
//       pcsRef.current.clear();

//       localStreamRef.current?.getTracks().forEach((t) => t.stop());
//       localStreamRef.current = null;
//       setIsStreaming(false);
//       await postMessage({ type: "stream-stop", from: clientId });
//     } catch (err) {
//       console.error("stop streaming error", err);
//     }
//   }

//   function createPeerConnection(otherId: string, isViewer: boolean) {
//     const pc = new RTCPeerConnection(rtcConfig);

//     pc.onicecandidate = (ev) => {
//       if (ev.candidate) {
//         postMessage({
//           type: "candidate",
//           from: clientId,
//           to: otherId,
//           candidate: ev.candidate,
//         });
//       }
//     };

//     if (isViewer) {
//       // Viewer: create a persistent MediaStream and append incoming tracks
//       const incoming = new MediaStream();
//       remoteStreamRef.current = incoming;
//       if (remoteVideoRef.current) {
//         remoteVideoRef.current.srcObject = incoming;
//         remoteVideoRef.current.muted = true; // mute remote to allow autoplay in many browsers
//         remoteVideoRef.current.playsInline = true;
//       }

//       pc.ontrack = (ev) => {
//         try {
//           if (ev.track) incoming.addTrack(ev.track);
//         } catch (e) {
//           // ignore
//         }
//         if (remoteVideoRef.current) {
//           remoteVideoRef.current.srcObject = incoming;
//           remoteVideoRef.current.muted = true;
//           remoteVideoRef.current.play().catch(() => {});
//         }
//       };
//     } else {
//       // Broadcaster: attach local stream tracks (screen + audio)
//       const s = localStreamRef.current;
//       if (s) {
//         for (const track of s.getTracks()) pc.addTrack(track, s);
//       }
//     }

//     // Apply any buffered ICE candidates
//     const buffered = candidateBufferRef.current.get(otherId);
//     if (buffered && buffered.length) {
//       for (const c of buffered) {
//         try {
//           pc.addIceCandidate(c);
//         } catch (e) {
//           /* ignore */
//         }
//       }
//       candidateBufferRef.current.delete(otherId);
//     }

//     pcsRef.current.set(otherId, pc);
//     return pc;
//   }

//   async function handleSignal(msg: any) {
//     if (!msg) return;
//     const t = msg.type;

//     if (t === "init") {
//       if (Array.isArray(msg.streams)) setStreams(msg.streams);
//       return;
//     }

//     if (t === "stream-start") {
//       updateStreams((prev) => {
//         const exists = prev.find((p) => p.id === msg.from);
//         if (exists)
//           return prev.map((p) =>
//             p.id === msg.from
//               ? { ...p, isStreaming: true, name: msg.name || p.name }
//               : p,
//           );
//         return [
//           { id: msg.from, name: msg.name || "", isStreaming: true },
//           ...prev,
//         ];
//       });
//       return;
//     }

//     if (t === "stream-stop") {
//       updateStreams((prev) => prev.filter((p) => p.id !== msg.from));
//       // if we were watching them, stop
//       if (watching === msg.from) {
//         stopWatching();
//       }
//       return;
//     }

//     // signaling for WebRTC
//     if (t === "join-request") {
//       // someone wants to watch us -> we are broadcaster
//       if (msg.to !== clientId) return;
//       const viewerId = msg.from;
//       const pc = createPeerConnection(viewerId, false);
//       try {
//         const offer = await pc.createOffer();
//         await pc.setLocalDescription(offer);
//         await postMessage({
//           type: "offer",
//           from: clientId,
//           to: viewerId,
//           sdp: pc.localDescription,
//         });
//       } catch (err) {
//         console.error("offer creation failed", err);
//       }
//       return;
//     }

//     if (t === "offer") {
//       if (msg.to !== clientId) return;
//       // viewer receives offer from broadcaster
//       const streamerId = msg.from;
//       const pc = createPeerConnection(streamerId, true);
//       try {
//         await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
//         const answer = await pc.createAnswer();
//         await pc.setLocalDescription(answer);
//         await postMessage({
//           type: "answer",
//           from: clientId,
//           to: streamerId,
//           sdp: pc.localDescription,
//         });
//       } catch (err) {
//         console.error("handling offer failed", err);
//       }
//       setWatching(streamerId);
//       return;
//     }

//     if (t === "answer") {
//       if (msg.to !== clientId) return;
//       const pc = pcsRef.current.get(msg.from);
//       if (!pc) return;
//       try {
//         await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
//       } catch (err) {
//         console.error("set remote answer failed", err);
//       }
//       return;
//     }

//     if (t === "candidate") {
//       if (msg.to !== clientId) return;
//       const fromId = msg.from;
//       const pc = pcsRef.current.get(fromId);
//       const candidate = msg.candidate as RTCIceCandidateInit;
//       if (!pc) {
//         // Buffer candidate until peer connection exists
//         const buf = candidateBufferRef.current.get(fromId) || [];
//         buf.push(candidate);
//         candidateBufferRef.current.set(fromId, buf);
//         return;
//       }
//       try {
//         await pc.addIceCandidate(candidate);
//       } catch (err) {
//         console.error("addIceCandidate failed", err);
//       }
//       return;
//     }
//   }

//   async function watchStream(streamerId: string) {
//     if (!clientId) return;
//     // send join request to streamer
//     await postMessage({ type: "join-request", from: clientId, to: streamerId });
//     // when streamer responds with offer, handler will create pc and set watching
//   }

//   async function stopWatching() {
//     // close pc with streamer
//     if (watching) {
//       const pc = pcsRef.current.get(watching);
//       if (pc)
//         try {
//           pc.close();
//         } catch {}
//       pcsRef.current.delete(watching);
//       setWatching(null);
//       if (remoteVideoRef.current) {
//         try {
//           (remoteVideoRef.current.srcObject as MediaStream | null)
//             ?.getTracks()
//             .forEach((t) => t.stop());
//         } catch {}
//         remoteVideoRef.current.srcObject = null;
//       }
//     }
//   }

//   // cleanup on unmount
//   useEffect(() => {
//     return () => {
//       // stop everything
//       stopWatching();
//       stopStreaming();
//       eventSourceRef.current?.close();
//     };
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, []);

//   if (comingSoon)
//     return (
//       <div className="w-full h-dvh flex flex-col gap-2 items-center justify-center">
//         <div className="leading-loose">
//           This Feature Is{" "}
//           <span className="bg-primarry text-black px-2 py-px pb-1 mx-1 rounded-2xl font-bold ">
//             Coming Soon
//           </span>
//         </div>
//         <Link
//           className="animate-pulse border-2 font-bold border-primarry px-3 py-1 rounded-lg"
//           href={"/"}
//         >
//           Home
//         </Link>
//       </div>
//     );

//   return (
//     <div className="w-full min-h-screen p-6">
//       <div className="flex items-center gap-4 mb-6">
//         <Button>
//           <Link href="/" className="flex items-center gap-2">
//             <RiArrowLeftLine /> Home
//           </Link>
//         </Button>
//         <div className="ml-auto">User: {userName ?? "(not set)"}</div>
//       </div>

//       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
//         <div className="border rounded p-4">
//           <h3 className="text-lg font-semibold mb-2">Your Stream</h3>
//           {isStreaming ? (
//             <div className="flex flex-col gap-2">
//               <video
//                 ref={localVideoRef}
//                 className="w-full bg-black"
//                 autoPlay
//                 playsInline
//               />
//               <div className="flex gap-2">
//                 <Button onClick={stopStreaming}>Stop Stream</Button>
//                 <Button
//                   onClick={() => {
//                     navigator.clipboard?.writeText(window.location.href);
//                   }}
//                 >
//                   Copy Link
//                 </Button>
//               </div>
//             </div>
//           ) : (
//             <div className="flex flex-col gap-2">
//               <div className="text-sm text-muted-foreground">
//                 You are not streaming.
//               </div>
//               <Button onClick={startStreaming}>Start Screen Share</Button>
//             </div>
//           )}
//         </div>

//         <div className="border rounded p-4">
//           <h3 className="text-lg font-semibold mb-2">Active Streams</h3>
//           {streams.length === 0 ? (
//             <div>No one is streaming right now.</div>
//           ) : (
//             <ul className="flex flex-col gap-2">
//               {streams.map((s) => (
//                 <li
//                   key={s.id}
//                   className="flex items-center justify-between gap-2 border rounded p-2"
//                 >
//                   <div>
//                     <div className="font-medium">
//                       {s.name || `user-${s.id.slice(0, 4)}`}
//                     </div>
//                     <div className="text-sm text-muted-foreground">{s.id}</div>
//                   </div>
//                   <div className="flex gap-2">
//                     <Button onClick={() => watchStream(s.id)}>Watch</Button>
//                     <Button
//                       onClick={() =>
//                         postMessage({ type: "stream-stop", from: s.id })
//                       }
//                     >
//                       Stop (signal)
//                     </Button>
//                   </div>
//                 </li>
//               ))}
//             </ul>
//           )}
//         </div>

//         <div className="col-span-1 md:col-span-2 border rounded p-4">
//           <h3 className="text-lg font-semibold mb-2">Viewer</h3>
//           {watching ? (
//             <div className="flex flex-col gap-2">
//               <div>
//                 Watching:{" "}
//                 {streams.find((x) => x.id === watching)?.name ?? watching}
//               </div>
//               <video
//                 ref={remoteVideoRef}
//                 className="w-full bg-black"
//                 autoPlay
//                 playsInline
//               />
//               <div className="flex gap-2">
//                 <Button onClick={stopWatching}>Stop Watching</Button>
//               </div>
//             </div>
//           ) : (
//             <div className="text-sm">Not watching anyone.</div>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// }
