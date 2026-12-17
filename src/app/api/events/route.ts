import type { NextRequest } from "next/server";
import type { UserServerEvent } from "@/shared/chat";
import { requireAuth } from "@/server/auth";
import { handler } from "@/server/http";
import { subscribeUser } from "@/server/realtime";

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 20_000;

/** Persistent authenticated SSE stream delivering live inbox messages, new DMs, room updates, mutes, reads & presence across ALL chats. */
export const GET = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  const encoder = new TextEncoder();

  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const send = (event: UserServerEvent) => write(`data: ${JSON.stringify(event)}\n\n`);

      // 2KB comment padding immediately flushes reverse-proxy SSE buffers (Railway/Envoy/Cloudflare/nginx)
      write(`:${" ".repeat(2048)}\n\nretry: 3000\n\n`);
      const { unsubscribe } = subscribeUser(user.id, send, () => cleanup());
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

      send({ type: "user.ready", userId: user.id });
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
