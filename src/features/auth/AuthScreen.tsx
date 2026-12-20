"use client";

import { ArrowRight, AtSign, Check, Eye, EyeOff, Lock, ShieldCheck, Sparkles, User as UserIcon, X } from "lucide-react";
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

  const bracketColor = isRejected
    ? "border-danger"
    : isLocked
      ? "border-online"
      : "border-accent";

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
    void animateOrb(
      orbScope.current,
      { scale: [1, 1.16, 0.96, 1] },
      { duration: 0.2, ease: "easeOut" },
    );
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
        marginTop:
          stackPosition === "top" || stackPosition === "single"
            ? 0
            : converged
              ? -1
              : 14,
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
  const [bio, setBio] = useState("");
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

  const isBusy = phase === "scanning" || phase === "rejected" || phase === "locked" || phase === "accepted" || phase === "exiting";
  const isConverged = phase === "scanning" || phase === "rejected" || phase === "locked";
  const isSuccessPhase = phase === "accepted" || phase === "exiting";

  const switchMode = (next: AuthMode) => {
    if (next === mode || isBusy) return;
    setMode(next);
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

    schedule(() => {
      setError(message);
      setPhase("idle");
    }, reducedMotion ? 160 : 540);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;

    const normalized = username.trim().replace(/^@+/, "");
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
              bio: bio.trim(),
            })
          : authApi.login({
              username: normalized,
              password,
            });

      const [{ user }] = await Promise.all([apiPromise, scanTimer]);

      setVerifiedName(user.displayName || `@${user.username}`);

      // Step 1: Lock the stacked inputs & scanner brackets in emerald green
      setPhase("locked");

      const lockMs = reducedMotion ? 160 : 580;
      const acceptedHoldMs = reducedMotion ? 500 : 1550;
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
      playRejectAnimation(err instanceof ApiError ? err.message : "Invalid username or password");
    }
  };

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
          animate={
            phase === "exiting"
              ? { opacity: 0, y: -14, scale: 0.97 }
              : { opacity: 1, y: 0, scale: 1 }
          }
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
                          : mode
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
                        ? "Credentials Matched"
                        : phase === "scanning"
                          ? "Verifying Credentials"
                          : mode === "login"
                            ? "Sign in to Gosip"
                            : "Create your account"}
                  </h1>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {isSuccessPhase
                      ? `Welcome, ${verifiedName}. Opening your chats…`
                      : phase === "locked"
                        ? "Access granted — preparing your workspace…"
                        : phase === "scanning"
                          ? "Scanning your credentials securely…"
                          : mode === "login"
                            ? "Enter your username and password to continue."
                            : "Choose a unique @username for groups, DMs, and Saved Messages."}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Segmented Mode Switcher — collapses smoothly as soon as credentials lock */}
          <motion.div
            initial={false}
            animate={{
              height: phase === "locked" || isSuccessPhase ? 0 : "auto",
              opacity: phase === "locked" || isSuccessPhase ? 0 : phase === "scanning" ? 0.45 : 1,
              marginTop: phase === "locked" || isSuccessPhase ? 0 : 16,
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
            <div
              ref={stageScope}
              className={cn(
                "relative flex flex-col justify-center",
                mode === "login" ? "min-h-[168px]" : "min-h-[304px]",
              )}
            >
              <AnimatePresence mode="wait" initial={false}>
                {isSuccessPhase ? (
                  /* Converged Center Glossy Square + Smooth Animated Green Tick */
                  <motion.div
                    key="verified-center"
                    initial={{ opacity: 0, scale: 0.68 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ type: "spring", stiffness: 360, damping: 24 }}
                    className="flex flex-col items-center justify-center py-6"
                  >
                    <div className="relative flex items-center justify-center">
                      {/* Soft expanding emerald pulse ring */}
                      {!reducedMotion && (
                        <motion.span
                          initial={{ scale: 0.78, opacity: 0.75 }}
                          animate={{ scale: 1.85, opacity: 0 }}
                          transition={{ duration: 0.85, ease: "easeOut" }}
                          aria-hidden="true"
                          className="pointer-events-none absolute size-[76px] rounded-[22px] border-2 border-online"
                        />
                      )}

                      {/* Sleek Glassy Rounded Square Badge */}
                      <motion.div
                        initial={{ rotate: -6 }}
                        animate={{ rotate: 0 }}
                        transition={{ type: "spring", stiffness: 380, damping: 22 }}
                        className="relative flex size-[80px] items-center justify-center rounded-[22px] border border-online/65 bg-surface shadow-[0_0_38px_rgba(74,210,124,0.34),inset_0_1px_0_rgba(255,255,255,0.16)]"
                      >
                        <svg viewBox="0 0 36 36" fill="none" className="size-10" aria-hidden="true">
                          <motion.path
                            d="M9 18.5L15.2 24.5L27.5 11.5"
                            stroke="var(--online)"
                            strokeWidth="3.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={{ pathLength: 0, opacity: 0.4 }}
                            animate={{ pathLength: 1, opacity: 1 }}
                            transition={{ duration: 0.48, delay: 0.08, ease: EASE_SMOOTH }}
                          />
                        </svg>
                      </motion.div>
                    </div>
                  </motion.div>
                ) : (
                  /* Input Stack + Barcode Scanner Viewfinder */
                  <motion.div
                    key="inputs-stage"
                    initial={false}
                    exit={{ opacity: 0, scale: 0.76, filter: "blur(4px)" }}
                    transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                    className="relative"
                  >
                    <AnimatePresence>
                      {(phase === "scanning" || phase === "rejected" || phase === "locked") && (
                        <BarcodeScannerOverlay state={phase} />
                      )}
                    </AnimatePresence>

                    <div className="relative flex flex-col">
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

                      {mode === "register" && (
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
                          stackPosition="middle"
                          autoComplete="name"
                          dir="auto"
                          maxLength={LIMITS.maxNameLength}
                          required
                        />
                      )}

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
                        dropDelay={mode === "register" ? 0.19 : 0.14}
                        focused={focusedField === "password"}
                        onFocus={() => setFocusedField("password")}
                        onBlur={() => setFocusedField((f) => (f === "password" ? null : f))}
                        readOnly={isBusy}
                        hasError={showErrorBorder}
                        isLockedSuccess={phase === "locked"}
                        converged={isConverged}
                        stackPosition={mode === "register" ? "middle" : "bottom"}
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

                      {mode === "register" && (
                        <SmoothField
                          id="auth-bio"
                          label={
                            <>
                              Bio <span className="text-subtle">(optional)</span>
                            </>
                          }
                          value={bio}
                          onChange={(v) => {
                            setBio(v);
                            clearErrorOnEdit();
                          }}
                          placeholder="A short line about yourself"
                          icon={<Sparkles className="size-3.5" aria-hidden="true" />}
                          dropDelay={0.26}
                          focused={focusedField === "bio"}
                          onFocus={() => setFocusedField("bio")}
                          onBlur={() => setFocusedField((f) => (f === "bio" ? null : f))}
                          readOnly={isBusy}
                          hasError={showErrorBorder}
                          isLockedSuccess={phase === "locked"}
                          converged={isConverged}
                          stackPosition="bottom"
                          dir="auto"
                          maxLength={LIMITS.maxBioLength}
                        />
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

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
                    <span>Verifying…</span>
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
                    <span>Verified &amp; Secured</span>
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
                    key={`btn-${mode}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                    className="inline-flex items-center gap-2"
                  >
                    <span>{mode === "login" ? "Sign in" : "Create account"}</span>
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
