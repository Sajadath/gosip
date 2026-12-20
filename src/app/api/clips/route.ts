import { requireAuth } from "@/server/auth";
import { handler, json, HttpError } from "@/server/http";
import { prisma } from "@/server/db";
import { createId } from "@/shared/id";
import { enforceRateLimit } from "@/server/rate-limit";
import sharp from "sharp";
export const GET = handler(async (req: Request) => {
  const { user } = await requireAuth(req);
  const id = new URL(req.url).searchParams.get("id");
  if (!id)
    return json(
      await prisma.clip.findMany({
        where: { ownerId: user.id },
        select: { id: true, kind: true, name: true },
        orderBy: { name: "asc" },
      }),
    );
  const clip = await prisma.clip.findFirst({ where: { id, ownerId: user.id } });
  if (!clip) throw new HttpError(404, "Not found");
  return new Response(new Uint8Array(clip.data), {
    headers: {
      "Content-Type": clip.kind === "gif" ? "image/gif" : "image/webp",
      "Cache-Control": "private, no-store",
    },
  });
});
export const DELETE = handler(async (req: Request) => {
  const { user } = await requireAuth(req);
  await prisma.clip.deleteMany({ where: { id: new URL(req.url).searchParams.get("id") || "", ownerId: user.id } });
  return json({ ok: true });
});
export const POST = handler(async (req: Request) => {
  const { user } = await requireAuth(req);
  enforceRateLimit("clips:" + user.id, 15, 60000);
  if (!Number(req.headers.get("content-length")) || Number(req.headers.get("content-length")) > 6 * 1024 ** 2)
    throw new HttpError(413, "Maximum upload is 6 MB");
  if ((await prisma.clip.count({ where: { ownerId: user.id } })) >= 100)
    throw new HttpError(409, "Library full (100 items)");
  const params = new URL(req.url).searchParams;
  const kind = params.get("kind") === "gif" ? "gif" : "sticker";
  const data = Buffer.from(await req.arrayBuffer());
  const image = sharp(data, { limitInputPixels: 16000000 });
  const meta = await image.metadata().catch(() => null);
  if (!meta || !(kind === "gif" ? meta.format === "gif" : ["png", "webp", "jpeg"].includes(meta.format ?? "")))
    throw new HttpError(400, "Unsupported image");
  const bytes =
    kind === "gif"
      ? data
      : await image.rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true }).webp().toBuffer();
  await prisma.clip.create({
    data: {
      id: createId(16),
      kind,
      ownerId: user.id,
      name: (params.get("name") || kind).slice(0, 80),
      data: new Uint8Array(bytes),
    },
  });
  return json({ ok: true });
});
