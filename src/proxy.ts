import { NextResponse, type NextRequest } from "next/server";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR } from "@/server/config";
export function proxy(req: NextRequest) {
  if (!existsSync(join(DATA_DIR, ".restoring"))) return NextResponse.next();
  const target = new URL("/restoring", req.url);
  target.searchParams.set("from", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(target);
}
export const config = {
  matcher: ["/", "/auth", "/admin", "/chat", "/mine", "/streams", "/dm/:path*", "/r/:path*"],
};
