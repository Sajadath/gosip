import { maintenance } from "@/server/maintenance";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  const headers = { "Cache-Control": "no-store, no-transform" };
  if (!req.headers.get("accept")?.includes("text/event-stream"))
    return Response.json(maintenance.progress, { headers });
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = () =>
        controller.enqueue(encoder.encode("data: " + JSON.stringify(maintenance.progress) + "\n\n"));
      const timer = setInterval(() => controller.enqueue(encoder.encode(": ping\n\n")), 20000);
      maintenance.listeners.add(send);
      cleanup = () => {
        clearInterval(timer);
        maintenance.listeners.delete(send);
      };
      req.signal.addEventListener("abort", cleanup, { once: true });
      controller.enqueue(encoder.encode(":" + " ".repeat(2048) + "\n\n"));
      send();
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      ...headers,
      "Content-Type": "text/event-stream",
      "Content-Encoding": "none",
      "X-Accel-Buffering": "no",
    },
  });
}
