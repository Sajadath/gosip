"use client";

import { useSyncExternalStore } from "react";
import {
  DARK_THEME_COLOR,
  LIGHT_THEME_COLOR,
  THEME_STORAGE_KEY,
} from "./theme-constants";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

const listeners = new Set<() => void>();
let initialized = false;

function notify() {
  for (const listener of listeners) listener();
}

function readStoredPreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === "light" || raw === "dark") return raw;
  } catch {
    // storage blocked
  }
  return "system";
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function syncDocumentMeta(preference: ThemePreference) {
  if (typeof document === "undefined") return;
  const content = preference === "system" ? "light dark" : preference;
  let schemeMeta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!schemeMeta) {
    schemeMeta = document.createElement("meta");
    schemeMeta.name = "color-scheme";
    document.head.appendChild(schemeMeta);
  }
  schemeMeta.content = content;

  const resolved: ResolvedTheme = preference === "system" ? getSystemTheme() : preference;
  const color = resolved === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
  const themeMetas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMetas.length > 0) {
    themeMetas.forEach((meta) => {
      meta.removeAttribute("media");
      meta.content = color;
    });
  } else {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = color;
    document.head.appendChild(meta);
  }
}

let currentPreference: ThemePreference = "system";

function ensureInitialized() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  currentPreference = readStoredPreference();
  syncDocumentMeta(currentPreference);

  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    currentPreference = readStoredPreference();
    syncDocumentMeta(currentPreference);
    notify();
  });

  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", () => {
    syncDocumentMeta(currentPreference);
    notify();
  });
}

function subscribe(callback: () => void) {
  ensureInitialized();
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function setThemePreference(next: ThemePreference) {
  ensureInitialized();
  currentPreference = next;
  try {
    if (next === "system") {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    }
  } catch {
    // storage blocked — still apply in-memory
  }
  syncDocumentMeta(next);
  notify();
}

/** Two-state toggle per Modern Web Guidance: switches opposite of rendered scheme, reverting to system when matching OS. */
export function toggleTheme() {
  ensureInitialized();
  const system = getSystemTheme();
  const rendered: ResolvedTheme = currentPreference === "system" ? system : currentPreference;
  const target: ResolvedTheme = rendered === "dark" ? "light" : "dark";
  setThemePreference(target === system ? "system" : target);
}

export function useTheme(): {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  system: ResolvedTheme;
  setPreference: (next: ThemePreference) => void;
  toggle: () => void;
} {
  const preference = useSyncExternalStore(
    subscribe,
    () => {
      ensureInitialized();
      return currentPreference;
    },
    (): ThemePreference => "system",
  );
  const system = useSyncExternalStore(
    subscribe,
    () => getSystemTheme(),
    (): ResolvedTheme => "dark",
  );
  const resolved: ResolvedTheme = preference === "system" ? system : preference;

  return {
    preference,
    resolved,
    system,
    setPreference: setThemePreference,
    toggle: toggleTheme,
  };
}
