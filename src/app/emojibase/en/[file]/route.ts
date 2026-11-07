import data from "emojibase-data/en/data.json";
import messages from "emojibase-data/en/messages.json";

const FILES: Record<string, unknown> = { "data.json": data, "messages.json": messages };

/** Self-hosted Emojibase data for the emoji picker, so it works without a CDN. */
export const dynamic = "force-static";

export function generateStaticParams() {
  return Object.keys(FILES).map((file) => ({ file }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const body = FILES[file];
  if (!body) return new Response("Not found", { status: 404 });
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
