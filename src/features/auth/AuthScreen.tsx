"use client";

import { ArrowRight, Eye, EyeOff, Lock, User as UserIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Button } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { Spinner } from "@/components/ui/Spinner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ApiError, authApi } from "@/features/chat/api";
import { cn } from "@/lib/cn";
import { SPRING_PANEL, SPRING_PILL, SPRING_SNAPPY } from "@/lib/motion";
import { LIMITS } from "@/shared/chat";
import { useAuth } from "./store";

type AuthMode = "login" | "register";

export function AuthScreen({
  nextPath = "/chat",
  initialMode = "login",
}: {
  nextPath?: string;
  initialMode?: AuthMode;
}) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    if (next === mode) return;
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const normalized = username.trim().replace(/^@+/, "");
      if (mode === "register") {
        const { user } = await authApi.register({
          username: normalized,
          displayName: displayName.trim() || normalized,
          password,
          bio: bio.trim(),
        });
        setUser(user);
        sileo.success({ title: `Welcome, ${user.displayName}` });
      } else {
        const { user } = await authApi.login({
          username: normalized,
          password,
        });
        setUser(user);
        sileo.success({ title: `Signed in as @${user.username}` });
      }
      router.replace(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not complete request");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="tg-wallpaper flex min-h-dvh flex-col">
      <header className="relative z-[1] mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-ink">
          <LogoMark className="size-8" />
          <span className="text-base font-semibold tracking-tight">Gosip</span>
        </Link>
        <ThemeToggle />
      </header>

      <div className="relative z-[1] flex flex-1 items-center justify-center px-4 pb-12 pt-4">
        <motion.section
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={SPRING_PANEL}
          className="tg-island w-full max-w-[408px] rounded-[26px] p-6 sm:p-7"
        >
          <div className="flex flex-col items-center text-center">
            <LogoMark className="size-13 shadow-sm" />
            <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink">
              {mode === "login" ? "Sign in to Gosip" : "Create your account"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {mode === "login"
                ? "Enter your username and password to access your chats."
                : "Choose a unique @username for groups, DMs, and Saved Messages."}
            </p>
          </div>

          {/* Segmented Mode Switcher */}
          <div
            className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-input-pill p-1"
            role="tablist"
            aria-label="Authentication mode"
          >
            {(
              [
                { id: "login", label: "Sign in" },
                { id: "register", label: "Create account" },
              ] as const
            ).map((item) => {
              const selected = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => switchMode(item.id)}
                  className={cn(
                    "relative h-9 rounded-full text-sm font-medium transition-colors duration-150",
                    selected ? "text-accent-text" : "text-muted hover:text-ink",
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-accent-subtle"
                    />
                  )}
                  <span className="relative z-[1]">{item.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
            <div>
              <label htmlFor="auth-username" className="mb-1.5 block text-xs font-medium text-muted">
                Username
              </label>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-3.5 text-sm font-medium text-subtle">@</span>
                <input
                  id="auth-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="sajad"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={LIMITS.maxUsernameLength}
                  required
                  className="h-11 w-full rounded-full bg-input-pill pl-8 pr-4 text-sm text-ink outline-none ring-1 ring-inset ring-line transition-shadow placeholder:text-subtle focus:ring-2 focus:ring-accent"
                />
              </div>
            </div>

            <AnimatePresence initial={false}>
              {mode === "register" && (
                <motion.div
                  key="display-name"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={SPRING_SNAPPY}
                  className="overflow-hidden"
                >
                  <div className="pb-0.5">
                    <label htmlFor="auth-display-name" className="mb-1.5 block text-xs font-medium text-muted">
                      Display name
                    </label>
                    <div className="relative flex items-center">
                      <UserIcon className="pointer-events-none absolute left-3.5 size-4 text-subtle" aria-hidden="true" />
                      <input
                        id="auth-display-name"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        autoComplete="name"
                        dir="auto"
                        maxLength={LIMITS.maxNameLength}
                        required={mode === "register"}
                        className="h-11 w-full rounded-full bg-input-pill pl-10 pr-4 text-sm text-ink outline-none ring-1 ring-inset ring-line transition-shadow placeholder:text-subtle focus:ring-2 focus:ring-accent"
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-muted">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="pointer-events-none absolute left-3.5 size-4 text-subtle" aria-hidden="true" />
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  minLength={mode === "register" ? LIMITS.minPasswordLength : 1}
                  maxLength={LIMITS.maxPasswordLength}
                  required
                  className="h-11 w-full rounded-full bg-input-pill pl-10 pr-11 text-sm text-ink outline-none ring-1 ring-inset ring-line transition-shadow placeholder:text-subtle focus:ring-2 focus:ring-accent"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 flex size-8 items-center justify-center rounded-full text-subtle transition-colors hover:bg-raised hover:text-ink"
                >
                  {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {mode === "register" && (
                <motion.div
                  key="bio-field"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={SPRING_SNAPPY}
                  className="overflow-hidden"
                >
                  <div className="pb-0.5">
                    <label htmlFor="auth-bio" className="mb-1.5 block text-xs font-medium text-muted">
                      Bio <span className="text-subtle">(optional)</span>
                    </label>
                    <input
                      id="auth-bio"
                      type="text"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="A short line about yourself"
                      dir="auto"
                      maxLength={LIMITS.maxBioLength}
                      className="h-11 w-full rounded-full bg-input-pill px-4 text-sm text-ink outline-none ring-1 ring-inset ring-line transition-shadow placeholder:text-subtle focus:ring-2 focus:ring-accent"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {error && (
                <motion.p
                  key="auth-error"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={SPRING_SNAPPY}
                  role="alert"
                  className="rounded-2xl bg-danger-subtle px-3.5 py-2.5 text-xs font-medium text-danger"
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>

            <Button type="submit" variant="primary" size="lg" disabled={submitting} className="mt-2 w-full">
              {submitting ? (
                <Spinner className="size-4" />
              ) : (
                <>
                  <span>{mode === "login" ? "Sign in" : "Create account"}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </form>
        </motion.section>
      </div>
    </main>
  );
}
