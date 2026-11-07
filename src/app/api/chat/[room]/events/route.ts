import type { NextRequest } from "next/server";
import type { ServerEvent } from "@/shared/chat";
import { createId } from "@/shared/id";
import { idSchema, nameSchema } from "@/shared/schemas";
import { handler, resolveRoom } from "@/server/http";
import { getMembers } from "@/server/members";
import { getHub } from "@/server/realtime";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 20_000;

/** Server-Sent Events stream: messages, reactions, members/presence and typing for one room. */
export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const room = await resolveRoom(params);
  const search = request.nextUrl.searchParams;
  const parsedId = idSchema.safeParse(search.get("clientId"));
  const parsedName = nameSchema.safeParse(search.get("name") ?? "");
  const member = {
    id: parsedId.success ? parsedId.data : createId(),
    name: parsedName.success ? parsedName.data : "Anonymous",
  };

  const hub = getHub(room);
  const directoryChanged = await getMembers(room).touch(member.id, member.name);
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

      write("retry: 3000\n\n");
      const unsubscribe = hub.subscribe(member, send);
      if (directoryChanged) hub.announceMembers();
      const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed by the runtime
        }
      };
      request.signal.addEventListener("abort", cleanup, { once: true });

      send({ type: "ready", members: await hub.members() });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});
