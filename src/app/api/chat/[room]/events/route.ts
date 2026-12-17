import type { NextRequest } from "next/server";
import type { ServerEvent } from "@/shared/chat";
import { requireAuth } from "@/server/auth";
import { handler } from "@/server/http";
import { getHub } from "@/server/realtime";
import { requireRoomAccess } from "@/server/rooms";
import { handlePeerDisconnect, listRoomStreams } from "@/server/streams";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 20_000;

/** Authenticated Server-Sent Events stream for one room (messages, presence, and live stream signaling). */
export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);

  const hub = getHub(access.room.id);
  const encoder = new TextEncoder();

  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const send = (event: ServerEvent) => write(`data: ${JSON.stringify(event)}\n\n`);

      // 2KB comment padding immediately flushes reverse-proxy SSE buffers (Railway/Envoy/Cloudflare/nginx)
      write(`:${" ".repeat(2048)}\n\nretry: 3000\n\n`);
      const { peerId, unsubscribe } = hub.subscribe(
        user.id,
        send,
        () => cleanup(),
        (disconnectedPeerId) => handlePeerDisconnect(access.room.id, disconnectedPeerId),
      );
      const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      request.signal.addEventListener("abort", cleanup, { once: true });

      send({
        type: "ready",
        peerId,
        members: await hub.members(),
        room: access.info,
        streams: listRoomStreams(access.room.id),
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      "Content-Encoding": "none",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});
