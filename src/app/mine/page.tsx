import { redirect } from "next/navigation";
import { getSession } from "@/server/auth";
import { ensureSavedRoom } from "@/server/rooms";

export const dynamic = "force-dynamic";

export default async function SavedRedirectPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/auth?next=/mine");
  const saved = await ensureSavedRoom(ctx.user.id);
  redirect(saved.href);
}
