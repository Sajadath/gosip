"use client";

import { ArrowLeft, Eye, EyeOff, Lock, Shield } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ApiError } from "@/features/chat/api";
import { adminApi } from "./api";

export function AdminLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await adminApi.login({ username: username.trim(), password });
      sileo.success({ title: "Signed in to Admin Panel" });
      router.refresh();
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : "Invalid admin credentials";
      setErrorMsg(msg);
      sileo.error({ title: "Admin sign in failed", description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-8 text-ink">
      <div className="fixed right-4 top-4 flex items-center gap-2">
        <ThemeToggle />
      </div>

      <div className="tg-island w-full max-w-sm rounded-[24px] p-6 sm:p-7">
        <div className="mb-5 flex flex-col items-center text-center">
          <span className="mb-3 flex size-13 items-center justify-center rounded-2xl bg-accent-subtle text-accent-text">
            <Shield className="size-6" aria-hidden="true" />
          </span>
          <h1 className="text-lg font-bold tracking-tight text-ink">Gosip Admin Panel</h1>
          <p className="mt-1 text-xs text-muted">Sign in with your administrator credentials</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="admin-login-username" className="mb-1 block text-xs font-medium text-muted">
              Admin username
            </label>
            <input
              id="admin-login-username"
              type="text"
              required
              autoFocus
              autoComplete="username"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className="h-11 w-full rounded-xl bg-input-pill px-3.5 text-sm text-ink outline-none ring-1 ring-line transition focus:ring-accent"
            />
          </div>

          <div>
            <label htmlFor="admin-login-password" className="mb-1 block text-xs font-medium text-muted">
              Admin password
            </label>
            <div className="relative flex items-center">
              <input
                id="admin-login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="h-11 w-full rounded-xl bg-input-pill pl-3.5 pr-10 text-sm text-ink outline-none ring-1 ring-line transition focus:ring-accent"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 flex size-7 items-center justify-center rounded-full text-subtle hover:bg-raised hover:text-ink"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="rounded-xl bg-danger-subtle px-3 py-2 text-xs font-medium text-danger">
              {errorMsg}
            </p>
          )}

          <Button type="submit" variant="primary" size="lg" disabled={submitting} className="mt-1 w-full">
            {submitting ? <Spinner className="size-4" /> : <Lock className="size-4" />}
            Sign in to Admin Panel
          </Button>
        </form>

        <div className="mt-5 border-t border-line pt-4 text-center">
          <Link
            href="/chat"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to Gosip Chat
          </Link>
        </div>
      </div>
    </div>
  );
}
