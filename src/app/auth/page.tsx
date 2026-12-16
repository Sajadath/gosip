import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/features/auth/AuthScreen";
import { getSession } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

function safeNext(raw?: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/chat";
  return raw;
}

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNext(params.next);
  const ctx = await getSession();
  if (ctx) redirect(nextPath);

  const initialMode = params.mode === "register" ? "register" : "login";
  return <AuthScreen nextPath={nextPath} initialMode={initialMode} />;
}
