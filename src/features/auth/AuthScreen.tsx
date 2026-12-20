"use client";

import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Check,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  KeyRound,
  User as UserIcon,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { sileo } from "sileo";
import { LogoMark } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ApiError, authApi } from "@/features/chat/api";
import { cn } from "@/lib/cn";
import { EASE_SMOOTH, SPRING_PANEL, SPRING_PILL, SPRING_SNAPPY } from "@/lib/motion";
import { LIMITS } from "@/shared/chat";
import { useElementHeight } from "@/hooks/useElementHeight";
import { useAuth } from "./store";

type AuthMode = "login" | "register";
type FlowPhase = "idle" | "scanning" | "rejected" | "locked" | "accepted" | "exiting";

/**
 * Precision barcode / biometric viewfinder overlay with 4 corner brackets
 * and a sweeping luminous laser beam across the converged inputs.
 */
function BarcodeScannerOverlay({ state }: { state: "scanning" | "rejected" | "locked" }) {
  const reducedMotion = useReducedMotion();
  const isRejected = state === "rejected";
  const isLocked = state === "locked";

  const bracketColor = isRejected ? "border-danger" : isLocked ? "border-online" : "border-accent";

  const beamGradient = isRejected
    ? "from-transparent via-[#ff5964] to-transparent"
    : isLocked
      ? "from-transparent via-[#4ad27c] to-transparent"
      : "from-transparent via-[#a594f9] to-transparent";

  const glowColor = isRejected
    ? "rgba(255, 89, 100, 0.28)"
    : isLocked
      ? "rgba(74, 210, 124, 0.32)"
      : "rgba(135, 116, 225, 0.28)";

  return (
    <motion.div
      aria-hidden="true"
      initial={{ opacity: 0, scale: 1.03 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.22, ease: EASE_SMOOTH }}
      className="pointer-events-none absolute -inset-2.5 z-20 rounded-[22px]"
    >
      {/* Clipped inner area for soft tint & laser sweep */}
      <div className="relative size-full overflow-hidden rounded-[22px]">
        <motion.div
          animate={{ opacity: isRejected ? 0.16 : isLocked ? 0.14 : 0.08 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className={cn(
            "absolute inset-0 rounded-[22px] transition-colors duration-200",
            isRejected ? "bg-danger" : isLocked ? "bg-online" : "bg-accent",
          )}
        />

        {/* Sweeping Laser Barcode Beam */}
        {!reducedMotion && (
          <motion.div
            initial={{ top: "6%", opacity: 0 }}
            animate={
              state === "scanning"
                ? {
                    top: ["6%", "92%", "6%"],
                    opacity: [0.95, 1, 0.95],
                  }
                : {
                    top: "50%",
                    opacity: 0,
                  }
            }
            transition={
              state === "scanning"
                ? {
                    top: { duration: 1.15, repeat: Infinity, ease: "easeInOut" },
                    opacity: { duration: 0.2, ease: "easeOut" },
                  }
                : { duration: 0.28, ease: "easeOut" }
            }
            className="absolute inset-x-2"
          >
            <div
              className="absolute -inset-y-5 inset-x-0 blur-md"
              style={{
                background: `linear-gradient(180deg, transparent 0%, ${glowColor} 50%, transparent 100%)`,
              }}
            />
            <div
              className={cn("relative h-[2.5px] w-full rounded-full bg-gradient-to-r", beamGradient)}
              style={{
                boxShadow: isRejected
                  ? "0 0 14px 1px rgba(255, 89, 100, 0.9)"
                  : isLocked
                    ? "0 0 14px 1px rgba(74, 210, 124, 0.9)"
                    : "0 0 14px 1px rgba(165, 148, 249, 0.9)",
              }}
            />
          </motion.div>
        )}
      </div>

      {/* 4 Crisp Unclipped Scanner Viewfinder Corner Brackets */}
      <span
        className={cn(
          "absolute left-0 top-0 size-4 rounded-tl-[12px] border-l-[2.5px] border-t-[2.5px] transition-colors duration-200",
          bracketColor,
        )}
      />
      <span
        className={cn(
          "absolute right-0 top-0 size-4 rounded-tr-[12px] border-r-[2.5px] border-t-[2.5px] transition-colors duration-200",
          bracketColor,
        )}
      />
      <span
        className={cn(
          "absolute bottom-0 left-0 size-4 rounded-bl-[12px] border-b-[2.5px] border-l-[2.5px] transition-colors duration-200",
          bracketColor,
        )}
      />
      <span
        className={cn(
          "absolute bottom-0 right-0 size-4 rounded-br-[12px] border-b-[2.5px] border-r-[2.5px] transition-colors duration-200",
          bracketColor,
        )}
      />
    </motion.div>
  );
}

/**
 * Refined input with an inner clipped ball-drop orb animation (never overlaps labels),
 * gentle keystroke bounce, and zero remounting so focus and caret stay rock-solid.
 */
function SmoothField({
  id,
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  icon,
  dropDelay,
  focused,
  onFocus,
  onBlur,
  readOnly,
  hasError,
  isLockedSuccess,
  converged,
  stackPosition,
  rightSlot,
  autoComplete,
  autoCapitalize,
  spellCheck,
  dir,
  minLength,
  maxLength,
  required,
}: {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  type?: string;
  icon: ReactNode;
  dropDelay: number;
  focused: boolean;
  onFocus: () => void;
  onBlur: () => void;
  readOnly: boolean;
  hasError: boolean;
  isLockedSuccess: boolean;
  converged: boolean;
  stackPosition: "top" | "middle" | "bottom" | "single";
  rightSlot?: ReactNode;
  autoComplete?: string;
  autoCapitalize?: string;
  spellCheck?: boolean;
  dir?: "auto";
  minLength?: number;
  maxLength?: number;
  required?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const [orbScope, animateOrb] = useAnimate();
  const hasMountedRef = useRef(false);
  const filled = value.trim().length > 0;

  useEffect(() => {
    if (hasMountedRef.current) return;
    hasMountedRef.current = true;
    if (reducedMotion || !orbScope.current) return;
    void animateOrb(
      orbScope.current,
      { opacity: [0, 1], y: [-18, 2, -2, 0], scaleX: [0.85, 1.1, 0.97, 1], scaleY: [1.18, 0.9, 1.03, 1] },
      { delay: dropDelay, duration: 0.45, ease: EASE_SMOOTH },
    );
  }, [animateOrb, dropDelay, orbScope, reducedMotion]);

  const triggerKeyBounce = () => {
    if (reducedMotion || !orbScope.current) return;
    void animateOrb(orbScope.current, { scale: [1, 1.16, 0.96, 1] }, { duration: 0.2, ease: "easeOut" });
  };

  const radiusClass = !converged
    ? "rounded-2xl"
    : stackPosition === "top"
      ? "rounded-t-2xl rounded-b-none"
      : stackPosition === "bottom"
        ? "rounded-b-2xl rounded-t-none"
        : stackPosition === "middle"
          ? "rounded-none"
          : "rounded-2xl";

  return (
    <motion.div
      initial={false}
      animate={{
        marginTop: stackPosition === "top" || stackPosition === "single" ? 0 : converged ? -1 : 14,
      }}
      transition={{ duration: 0.34, ease: EASE_SMOOTH }}
      className="relative"
      style={{ zIndex: focused ? 4 : isLockedSuccess ? 3 : 1 }}
    >
      {/* Label smoothly collapses as inputs stack together */}
      <motion.div
        initial={false}
        animate={{
          height: converged ? 0 : "auto",
          opacity: converged ? 0 : 1,
          marginBottom: converged ? 0 : 6,
        }}
        transition={{ duration: 0.24, ease: EASE_SMOOTH }}
        className="overflow-hidden"
      >
        <label htmlFor={id} className="block px-1 text-xs font-medium text-muted">
          {label}
        </label>
      </motion.div>

      <div
        data-field-idle={!focused && !hasError && !converged && !isLockedSuccess ? "true" : undefined}
        className={cn(
          "gosip-field relative flex h-12 items-center overflow-hidden border bg-[var(--field-bg)] transition-[border-color,box-shadow,background-color,border-radius] duration-250",
          radiusClass,
          isLockedSuccess
            ? "[--field-bg:var(--surface)] border-online/70 shadow-[0_0_0_2px_rgba(74,210,124,0.16)]"
            : hasError
              ? "[--field-bg:var(--input-pill)] border-danger/70 shadow-[0_0_0_3px_rgba(255,89,100,0.12)]"
              : converged
                ? "[--field-bg:var(--surface)] border-accent/50 shadow-sm"
                : focused
                  ? "[--field-bg:var(--surface)] border-accent shadow-[0_0_0_3px_var(--accent-subtle),0_8px_20px_-10px_rgba(135,116,225,0.4)]"
                  : "[--field-bg:var(--input-pill)] border-line hover:border-line-strong",
        )}
      >
        {/* Smooth ball-drop orb socket clipped inside the input pill */}
        <div className="ml-2.5 flex size-8 shrink-0 items-center justify-center">
          <div
            ref={orbScope}
            className={cn(
              "relative flex size-7 items-center justify-center rounded-full transition-[background-color,color,box-shadow,transform] duration-200",
              focused && !converged && "-translate-y-0.5",
              isLockedSuccess
                ? "bg-online text-white shadow-[0_2px_12px_rgba(74,210,124,0.5)]"
                : hasError
                  ? "bg-danger text-white shadow-[0_2px_10px_rgba(255,89,100,0.45)]"
                  : converged
                    ? "bg-accent text-accent-ink shadow-[0_2px_10px_rgba(135,116,225,0.45)]"
                    : focused
                      ? "bg-accent text-accent-ink shadow-[0_3px_12px_rgba(135,116,225,0.5)]"
                      : filled
                        ? "bg-accent-subtle text-accent-text"
                        : "bg-raised text-subtle",
            )}
          >
            {isLockedSuccess ? <Check className="size-3.5 stroke-[3]" aria-hidden="true" /> : icon}
            {(focused || converged || hasError || isLockedSuccess) && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-1.5 top-1 size-1 rounded-full bg-white/75"
              />
            )}
          </div>
        </div>

        <input
          id={id}
          type={type}
          value={value}
          readOnly={readOnly}
          onChange={(e) => {
            onChange(e.target.value);
            triggerKeyBounce();
          }}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCapitalize={autoCapitalize}
          spellCheck={spellCheck}
          dir={dir}
          minLength={minLength}
          maxLength={maxLength}
          required={required}
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm text-ink outline-none placeholder:text-subtle"
        />

        {rightSlot && !converged && <div className="pr-1.5">{rightSlot}</div>}
      </div>
    </motion.div>
  );
}

export function AuthScreen({
  nextPath = "/chat",
  initialMode = "login",
}: {
  nextPath?: string;
  initialMode?: AuthMode;
}) {
  const router = useRouter();
  const { setUser } = useAuth();
  const reducedMotion = useReducedMotion();
  const [stageScope, animateStage] = useAnimate();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [detailsDone, setDetailsDone] = useState(false);
  const [inviteRequired, setInviteRequired] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const details = mode === "register" && !detailsDone;
  const page = mode === "login" ? "login" : details ? "identity" : "password";
  const fields = useRef<HTMLDivElement>(null);
  const height = useElementHeight(fields);
  const [invite, setInvite] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [phase, setPhase] = useState<FlowPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [verifiedName, setVerifiedName] = useState("");

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  };

  const isBusy =
    phase === "scanning" ||
    phase === "rejected" ||
    phase === "locked" ||
    phase === "accepted" ||
    phase === "exiting";
  const isConverged = phase !== "idle";
  const isSuccessPhase = phase === "accepted" || phase === "exiting";

  const switchMode = (next: AuthMode) => {
    if (next === mode || isBusy) return;
    setMode(next);
    setDetailsDone(false);
    setPassword("");
    setConfirmation("");
    setShowPassword(false);
    setFocusedField(null);
    setError(null);
    setPhase("idle");
  };

  const clearErrorOnEdit = () => {
    if (error) setError(null);
  };

  const playRejectAnimation = (message: string) => {
    setPhase("rejected");

    if (!reducedMotion && stageScope.current) {
      void animateStage(
        stageScope.current,
        { x: [0, -10, 10, -7, 7, -3, 0] },
        { duration: 0.44, ease: "easeInOut" },
      );
    }

    schedule(
      () => {
        setError(message);
        setPhase("idle");
      },
      reducedMotion ? 160 : 540,
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;

    const normalized = username.trim().replace(/^@+/, "");
    if (details) {
      if (!normalized || !displayName.trim()) return playRejectAnimation("Enter your username and display name.");
      setError(null);
      setFocusedField(null);
      setPhase("scanning");
      try {
        const [result] = await Promise.all([
          authApi.checkUsername(normalized, displayName.trim()),
          new Promise((resolve) => schedule(() => resolve(true), reducedMotion ? 0 : 1250)),
        ]);
        setUsername(result.username);
        setInviteRequired(result.inviteRequired);
        setPhase("locked");
        schedule(
          () => {
            setDetailsDone(true);
            setPhase("idle");
            schedule(() => document.getElementById("auth-password")?.focus({ preventScroll: true }), 40);
          },
          reducedMotion ? 160 : 1250,
        );
      } catch (err) {
        playRejectAnimation(err instanceof ApiError ? err.message : "Couldn't check username. Try again.");
      }
      return;
    }
    if (mode === "register") {
      if (password.length < LIMITS.minPasswordLength)
        return playRejectAnimation("Use at least " + LIMITS.minPasswordLength + " characters.");
      if (password !== confirmation) return playRejectAnimation("Passwords don't match.");
      if (inviteRequired && !invite.trim()) return playRejectAnimation("Enter your invite code.");
    }
    if (!normalized || !password) {
      playRejectAnimation("Enter both your username and password.");
      return;
    }

    setError(null);
    setFocusedField(null);
    setPhase("scanning");

    // Guarantee a full, smooth barcode scanner sweep before showing the outcome
    const minScanMs = reducedMotion ? 220 : 1200;
    const scanTimer = new Promise<void>((resolve) => {
      schedule(resolve, minScanMs);
    });

    try {
      const apiPromise =
        mode === "register"
          ? authApi.register({
              username: normalized,
              displayName: displayName.trim() || normalized,
              password,
              invite,
            })
          : authApi.login({
              username: normalized,
              password,
            });

      const [{ user }] = await Promise.all([apiPromise, scanTimer]);

      setVerifiedName(user.displayName || `@${user.username}`);

      // Step 1: Lock the stacked inputs & scanner brackets in emerald green
      setPhase("locked");

      const lockMs = reducedMotion ? 160 : 1450;
      const acceptedHoldMs = reducedMotion ? 500 : 1950;
      const exitMs = reducedMotion ? 140 : 320;

      schedule(() => {
        // Step 2: Collapse stacked inputs into centered glowing square + draw smooth green tick
        setPhase("accepted");
        sileo.success({
          title: mode === "register" ? `Welcome, ${user.displayName}` : `Signed in as @${user.username}`,
        });

        schedule(() => {
          // Step 3: Gentle exit fade BEFORE updating global auth & navigating
          setPhase("exiting");
          schedule(() => {
            setUser(user);
            router.replace(nextPath);
          }, exitMs);
        }, acceptedHoldMs);
      }, lockMs);
    } catch (err) {
      await new Promise<void>((resolve) => schedule(resolve, reducedMotion ? 80 : 460));
      if (mode === "register" && err instanceof ApiError) {
        if (err.status === 409) setDetailsDone(false);
        if (err.status === 403) setInviteRequired(true);
      }
      playRejectAnimation(err instanceof ApiError ? err.message : "Unable to connect. Try again.");
    }
  };

  const finishing = !details && (phase === "locked" || isSuccessPhase);
  const showErrorBorder = phase === "rejected" || (!!error && phase === "idle");

  return (
    <main className="tg-wallpaper relative flex min-h-dvh flex-col overflow-hidden">
      <header className="relative z-[1] mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-ink">
          <LogoMark className="size-8" />
          <span className="text-base font-semibold tracking-tight">Gosip</span>
        </Link>
        <ThemeToggle />
      </header>

      <div className="relative z-[1] flex flex-1 items-center justify-center px-4 pb-12 pt-4">
        <motion.section
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={phase === "exiting" ? { opacity: 0, y: -14, scale: 0.97 } : { opacity: 1, y: 0, scale: 1 }}
          transition={phase === "exiting" ? { duration: 0.28, ease: EASE_SMOOTH } : SPRING_PANEL}
          className={cn(
            "tg-island relative w-full max-w-[408px] overflow-hidden rounded-[28px] border p-6 transition-[border-color,box-shadow] duration-500 sm:p-7",
            phase === "locked" || isSuccessPhase
              ? "border-online/50 shadow-[0_20px_60px_-15px_rgba(74,210,124,0.30)]"
              : phase === "rejected"
                ? "border-danger/50 shadow-[0_20px_50px_-15px_rgba(255,89,100,0.24)]"
                : "border-line-strong",
          )}
        >
          {/* Ambient top spotlight smoothly tinting with verification state */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute -top-24 left-1/2 h-44 w-72 -translate-x-1/2 rounded-full blur-3xl transition-colors duration-500",
              phase === "locked" || isSuccessPhase
                ? "bg-online/22"
                : phase === "rejected"
                  ? "bg-danger/22"
                  : phase === "scanning"
                    ? "bg-accent/25"
                    : "bg-accent/10",
            )}
          />

          {/* Header emblem + smooth crossfading title */}
          <div className="relative z-[1] flex flex-col items-center text-center">
            <motion.div
              animate={
                isSuccessPhase
                  ? { scale: [1, 1.08, 1] }
                  : phase === "scanning"
                    ? { scale: [1, 1.03, 1] }
                    : { scale: 1 }
              }
              transition={
                phase === "scanning"
                  ? { duration: 1.2, repeat: Infinity, ease: "easeInOut" }
                  : isSuccessPhase
                    ? { duration: 0.42, ease: EASE_SMOOTH }
                    : { duration: 0.22, ease: EASE_SMOOTH }
              }
              className="relative"
            >
              <LogoMark className="size-12 shadow-sm" />
            </motion.div>

            <div className="relative mt-4 min-h-[52px] w-full">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={
                    isSuccessPhase
                      ? "accepted"
                      : phase === "locked"
                        ? "locked"
                        : phase === "scanning"
                          ? "scanning"
                          : page
                  }
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                >
                  <h1 className="text-xl font-semibold tracking-tight text-ink">
                    {isSuccessPhase
                      ? mode === "register"
                        ? "Account Created"
                        : "Verified Successfully"
                      : phase === "locked"
                        ? details
                          ? "Username available"
                          : "Credentials Matched"
                        : phase === "scanning"
                          ? details
                            ? "Checking username"
                            : "Verifying Credentials"
                          : mode === "login"
                            ? "Sign in to Gosip"
                            : details
                              ? "Create your account"
                              : "Choose a password"}
                  </h1>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {isSuccessPhase
                      ? `Welcome, ${verifiedName}. Opening your chats…`
                      : phase === "locked"
                        ? details
                          ? "Your name is ready."
                          : "Access granted — preparing your workspace…"
                        : phase === "scanning"
                          ? details
                            ? "Looking up your username…"
                            : "Scanning your credentials securely…"
                          : mode === "login"
                            ? "Enter your username and password to continue."
                            : details
                              ? "Step 1 of 2 · Choose your name."
                              : `Step 2 of 2 · @${username}`}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Segmented Mode Switcher — collapses smoothly as soon as credentials lock */}
          <motion.div
            initial={false}
            animate={{
              height: isSuccessPhase ? 0 : "auto",
              opacity: isSuccessPhase ? 0 : phase === "scanning" ? 0.45 : 1,
              marginTop: isSuccessPhase ? 0 : 16,
            }}
            transition={{ duration: 0.26, ease: EASE_SMOOTH }}
            className={cn("relative z-[1] overflow-hidden", isBusy && "pointer-events-none")}
          >
            <div
              className="grid grid-cols-2 gap-1 rounded-full bg-input-pill p-1"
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
                    disabled={isBusy}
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
          </motion.div>

          {/* Main Form Stage — steady height prevents layout jumps during scan & morph */}
          <form onSubmit={handleSubmit} className="relative z-[1] mt-5" noValidate>
            <motion.div
              initial={false}
              animate={{ height: height || "auto" }}
              transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 340, damping: 35 }}
            >
              <div ref={fields}>
                {mode === "register" && (
                  <motion.div
                    initial={false}
                    animate={{
                      height: isSuccessPhase ? 0 : 24,
                      marginBottom: isSuccessPhase ? 0 : 16,
                      opacity: finishing ? 0 : 1,
                    }}
                    transition={{ duration: reducedMotion ? 0 : 0.38, ease: EASE_SMOOTH }}
                    className="flex items-center gap-2 overflow-hidden"
                  >
                    {detailsDone && (
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label="Back to name"
                        onClick={() => {
                          setDetailsDone(false);
                          setError(null);
                          setShowPassword(false);
                        }}
                        className="rounded-full p-1 text-muted hover:bg-raised"
                      >
                        <ArrowLeft size={16} />
                      </button>
                    )}
                    <div className="flex flex-1 gap-1.5" aria-hidden="true">
                      {[0, 1].map((i) => (
                        <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-input-pill">
                          <motion.div
                            className="h-full origin-left rounded-full bg-accent"
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: i === 0 || detailsDone ? 1 : 0 }}
                            transition={{ duration: 0.32, ease: EASE_SMOOTH }}
                          />
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
                <div ref={stageScope} className={cn("relative flex flex-col justify-center", "min-h-[168px]")}>
                  {finishing && (
                    <VerifiedStack
                      username={username}
                      displayName={detailsDone ? displayName : null}
                      invite={detailsDone && inviteRequired}
                      accepted={isSuccessPhase}
                    />
                  )}
                  <motion.div
                    initial={false}
                    animate={{ opacity: finishing ? 0 : 1 }}
                    transition={{
                      duration: reducedMotion ? 0 : 0.22,
                      delay: finishing && !reducedMotion ? 0.18 : 0,
                    }}
                    className="relative"
                    inert={finishing}
                  >
                    <AnimatePresence>
                      {(phase === "scanning" || phase === "rejected" || phase === "locked") && (
                        <BarcodeScannerOverlay state={phase} />
                      )}
                    </AnimatePresence>

                    <motion.div
                      key={page}
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                      className="relative flex flex-col"
                    >
                      {!detailsDone && (
                        <SmoothField
                          id="auth-username"
                          label="Username"
                          value={username}
                          onChange={(v) => {
                            setUsername(v);
                            clearErrorOnEdit();
                          }}
                          placeholder="@yourID"
                          icon={<AtSign className="size-3.5" aria-hidden="true" />}
                          dropDelay={0.05}
                          focused={focusedField === "username"}
                          onFocus={() => setFocusedField("username")}
                          onBlur={() => setFocusedField((f) => (f === "username" ? null : f))}
                          readOnly={isBusy}
                          hasError={showErrorBorder}
                          isLockedSuccess={phase === "locked"}
                          converged={isConverged}
                          stackPosition="top"
                          autoComplete="username"
                          autoCapitalize="none"
                          spellCheck={false}
                          maxLength={LIMITS.maxUsernameLength + 1}
                          required
                        />
                      )}

                      {details && (
                        <SmoothField
                          id="auth-display-name"
                          label="Display name"
                          value={displayName}
                          onChange={(v) => {
                            setDisplayName(v);
                            clearErrorOnEdit();
                          }}
                          placeholder="Your name"
                          icon={<UserIcon className="size-3.5" aria-hidden="true" />}
                          dropDelay={0.12}
                          focused={focusedField === "displayName"}
                          onFocus={() => setFocusedField("displayName")}
                          onBlur={() => setFocusedField((f) => (f === "displayName" ? null : f))}
                          readOnly={isBusy}
                          hasError={showErrorBorder}
                          isLockedSuccess={phase === "locked"}
                          converged={isConverged}
                          stackPosition="bottom"
                          autoComplete="name"
                          dir="auto"
                          maxLength={LIMITS.maxNameLength}
                          required
                        />
                      )}

                      {!details && (
                        <SmoothField
                          id="auth-password"
                          label="Password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(v) => {
                            setPassword(v);
                            clearErrorOnEdit();
                          }}
                          placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
                          icon={<Lock className="size-3.5" aria-hidden="true" />}
                          dropDelay={detailsDone ? 0.05 : 0.14}
                          focused={focusedField === "password"}
                          onFocus={() => setFocusedField("password")}
                          onBlur={() => setFocusedField((f) => (f === "password" ? null : f))}
                          readOnly={isBusy}
                          hasError={showErrorBorder}
                          isLockedSuccess={phase === "locked"}
                          converged={isConverged}
                          stackPosition={detailsDone ? "top" : "bottom"}
                          autoComplete={mode === "register" ? "new-password" : "current-password"}
                          minLength={mode === "register" ? LIMITS.minPasswordLength : 1}
                          maxLength={LIMITS.maxPasswordLength}
                          required
                          rightSlot={
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? "Hide password" : "Show password"}
                              className="flex size-8 items-center justify-center rounded-full text-subtle transition-colors hover:bg-raised hover:text-ink"
                            >
                              {showPassword ? (
                                <EyeOff className="size-4" aria-hidden="true" />
                              ) : (
                                <Eye className="size-4" aria-hidden="true" />
                              )}
                            </button>
                          }
                        />
                      )}
                      {detailsDone && (
                        <>
                          <SmoothField
                            id="auth-confirm"
                            label="Confirm password"
                            type={showPassword ? "text" : "password"}
                            value={confirmation}
                            onChange={(v) => {
                              setConfirmation(v);
                              clearErrorOnEdit();
                            }}
                            placeholder="Repeat your password"
                            icon={<Lock className="size-3.5" />}
                            focused={focusedField === "confirm"}
                            onFocus={() => setFocusedField("confirm")}
                            onBlur={() => setFocusedField(null)}
                            dropDelay={0.12}
                            readOnly={isBusy}
                            hasError={showErrorBorder}
                            isLockedSuccess={phase === "locked"}
                            converged={isConverged}
                            stackPosition={inviteRequired ? "middle" : "bottom"}
                            autoComplete="new-password"
                            maxLength={LIMITS.maxPasswordLength}
                            required
                          />
                          {inviteRequired && (
                            <SmoothField
                              id="auth-invite"
                              label="Invite code"
                              value={invite}
                              onChange={(v) => {
                                setInvite(v);
                                clearErrorOnEdit();
                              }}
                              placeholder="Enter your code"
                              icon={<KeyRound className="size-3.5" />}
                              focused={focusedField === "invite"}
                              onFocus={() => setFocusedField("invite")}
                              onBlur={() => setFocusedField(null)}
                              dropDelay={0.19}
                              readOnly={isBusy}
                              hasError={showErrorBorder}
                              isLockedSuccess={phase === "locked"}
                              converged={isConverged}
                              stackPosition="bottom"
                              autoComplete="off"
                              autoCapitalize="none"
                              spellCheck={false}
                              required
                            />
                          )}
                        </>
                      )}
                    </motion.div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
            {/* Clean inline error message — appears only once inputs separate back to idle */}
            <AnimatePresence initial={false}>
              {error && phase === "idle" && (
                <motion.p
                  key="auth-error"
                  initial={{ opacity: 0, height: 0, marginTop: 0 }}
                  animate={{ opacity: 1, height: "auto", marginTop: 12 }}
                  exit={{ opacity: 0, height: 0, marginTop: 0 }}
                  transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                  role="alert"
                  className="flex items-center gap-2 overflow-hidden rounded-2xl bg-danger-subtle px-3.5 py-2.5 text-xs font-medium text-danger"
                >
                  <X className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </motion.p>
              )}
            </AnimatePresence>

            {/* Primary Action Button — simultaneous crossfade so label is NEVER blank */}
            <motion.button
              type="submit"
              disabled={isBusy}
              whileTap={isBusy || reducedMotion ? undefined : { scale: 0.985 }}
              transition={SPRING_SNAPPY}
              className={cn(
                "relative mt-5 flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-full px-5 text-sm font-semibold transition-[background-color,box-shadow,color] duration-300",
                phase === "locked" || isSuccessPhase
                  ? "bg-online text-white shadow-[0_8px_24px_-6px_rgba(74,210,124,0.6)]"
                  : phase === "rejected"
                    ? "bg-danger text-white shadow-[0_8px_20px_-6px_rgba(255,89,100,0.5)]"
                    : "bg-accent text-accent-ink shadow-[0_8px_22px_-8px_rgba(135,116,225,0.55)] hover:bg-accent-hover disabled:opacity-90",
              )}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {phase === "scanning" ? (
                  <motion.span
                    key="btn-scan"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                    className="inline-flex items-center gap-2 text-white"
                  >
                    <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    <span>{details ? "Checking…" : "Verifying…"}</span>
                  </motion.span>
                ) : phase === "locked" || isSuccessPhase ? (
                  <motion.span
                    key="btn-ok"
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                    className="inline-flex items-center gap-2 text-white"
                  >
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    <span>{details ? "Available" : "Verified & Secured"}</span>
                  </motion.span>
                ) : phase === "rejected" ? (
                  <motion.span
                    key="btn-err"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                    className="inline-flex items-center gap-1.5 text-white"
                  >
                    <X className="size-4" aria-hidden="true" />
                    <span>Verification Failed</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key={`btn-${page}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                    className="inline-flex items-center gap-2"
                  >
                    <span>{mode === "login" ? "Sign in" : details ? "Continue" : "Create account"}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </form>
        </motion.section>
      </div>
    </main>
  );
}

// The front sheet stays mounted from the initial overlap through the check stroke.
function VerifiedStack({
  username,
  displayName,
  invite,
  accepted,
}: {
  username: string;
  displayName: string | null;
  invite: boolean;
  accepted: boolean;
}) {
  const reduced = useReducedMotion();
  const cards = [
    { icon: AtSign, label: username },
    ...(displayName !== null ? [{ icon: UserIcon, label: displayName }] : []),
    { icon: Lock, label: "••••••••" },
    ...(displayName !== null ? [{ icon: Lock, label: "••••••••" }] : []),
    ...(invite ? [{ icon: KeyRound, label: "••••••" }] : []),
  ];
  const previous = displayName === null ? 0 : 2;
  const center = (cards.length - previous - 1) / 2;
  const morph = reduced ? 0 : 0.52;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
      {cards.map(({ icon: Icon, label }, i) => {
        const front = i === 0;
        const prior = i < previous;
        const offset = i * 9 - (cards.length - 1) * 4.5;
        const start = prior ? -62 + i * 30 : (i - previous - center) * 47;
        return (
          <motion.div
            key={i}
            className="absolute flex items-center justify-center overflow-hidden border border-online/60 bg-surface shadow-md"
            style={{ zIndex: cards.length - i }}
            initial={
              reduced ? false : { y: start, opacity: 0, width: "calc(100% + 0px)", height: 48, borderRadius: 14 }
            }
            animate={
              accepted
                ? {
                    width: "calc(0% + 80px)",
                    height: 80,
                    borderRadius: 22,
                    y: 0,
                    opacity: front ? 1 : 0,
                    scale: 1,
                  }
                : {
                    width: "calc(100% + 0px)",
                    height: 52,
                    borderRadius: 16,
                    y: offset,
                    opacity: 1,
                    scale: 1 - i * 0.046,
                  }
            }
            transition={
              accepted
                ? { duration: morph, ease: EASE_SMOOTH, opacity: { duration: morph * 0.6 } }
                : {
                    duration: reduced ? 0 : 0.58,
                    delay: reduced ? 0 : 0.22 + (cards.length - 1 - i) * 0.075,
                    ease: EASE_SMOOTH,
                    opacity: { duration: reduced ? 0 : 0.2, delay: reduced ? 0 : prior ? 0.32 : 0.12 },
                  }
            }
          >
            <motion.div
              className="absolute inset-0 flex items-center gap-3 px-3 text-sm text-ink"
              initial={false}
              animate={{ opacity: accepted ? 0 : 1 }}
              transition={{ duration: reduced ? 0 : 0.15 }}
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-online/15 text-online">
                <Icon size={15} />
              </span>
              <span className="truncate">{label}</span>
              <Check className="ml-auto shrink-0 text-online" size={17} />
            </motion.div>
            {front && accepted && (
              <svg viewBox="0 0 36 36" className="size-10" fill="none">
                <motion.path
                  d="M9 18.5L15.2 24.5L27.5 11.5"
                  stroke="var(--online)"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: reduced ? 0 : 0.52, delay: morph * 0.82, ease: EASE_SMOOTH }}
                />
              </svg>
            )}
          </motion.div>
        );
      })}
      {accepted && !reduced && (
        <motion.span
          className="absolute size-20 rounded-[22px] border-2 border-online"
          initial={{ opacity: 0, scale: 1 }}
          animate={{ opacity: [0, 0.65, 0], scale: [1, 1, 1.72] }}
          transition={{ duration: 0.82, delay: morph, times: [0, 0.15, 1], ease: "easeOut" }}
        />
      )}
    </div>
  );
}
