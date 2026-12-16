import type { NextRequest } from "next/server";
import { AVATARS_DIR } from "@/server/config";
import { serveUpload } from "@/server/files";
import { handler } from "@/server/http";

type Context = { params: Promise<{ file: string }> };

export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const { file } = await params;
  return serveUpload(request, AVATARS_DIR, file, { privateCache: false });
});

export const HEAD = handler(async (request: NextRequest, { params }: Context) => {
  const { file } = await params;
  return serveUpload(request, AVATARS_DIR, file, { headOnly: true, privateCache: false });
});
