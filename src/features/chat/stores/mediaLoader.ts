"use client";

import { create } from "zustand";

export type MediaLoadStatus = "idle" | "loading" | "loaded" | "error";

export interface MediaLoadEntry {
  status: MediaLoadStatus;
  /** Real download fraction 0..1 when total bytes are known; null while waiting for first bytes / unknown size. */
  progress: number | null;
  loaded: number;
  total: number;
  objectUrl: string | null;
  error: string | null;
}

const IDLE_ENTRY: MediaLoadEntry = {
  status: "idle",
  progress: null,
  loaded: 0,
  total: 0,
  objectUrl: null,
  error: null,
};

interface MediaLoaderState {
  entries: Record<string, MediaLoadEntry>;
  start: (
    key: string,
    url: string,
    options?: { expectedSize?: number; fallbackUrl?: string },
  ) => Promise<string | null>;
  cancel: (key: string) => void;
  getEntry: (key: string) => MediaLoadEntry;
}

const activeControllers = new Map<string, AbortController>();
const activePromises = new Map<string, Promise<string | null>>();

async function streamToObjectUrl(
  url: string,
  signal: AbortSignal,
  expectedSize: number,
  onProgress: (loaded: number, total: number) => void,
): Promise<string> {
  const response = await fetch(url, {
    signal,
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const headerLength = Number(response.headers.get("content-length") ?? 0);
  const total = headerLength > 0 ? headerLength : expectedSize;
  const contentType = response.headers.get("content-type") || undefined;

  if (!response.body) {
    const blob = await response.blob();
    onProgress(blob.size, blob.size || total);
    return URL.createObjectURL(blob);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  let lastEmit = 0;

  // Report initial 0-byte state once headers arrive if total is known
  if (total > 0) {
    onProgress(0, total);
  }

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      loaded += value.byteLength;
      const now = performance.now();
      if (now - lastEmit >= 32 || (total > 0 && loaded >= total)) {
        lastEmit = now;
        onProgress(loaded, total);
      }
    }
  }

  onProgress(loaded, total || loaded);
  const blob = new Blob(chunks, contentType ? { type: contentType } : undefined);
  return URL.createObjectURL(blob);
}

export const useMediaLoader = create<MediaLoaderState>((set, get) => ({
  entries: {},

  getEntry(key) {
    return get().entries[key] ?? IDLE_ENTRY;
  },

  cancel(key) {
    const controller = activeControllers.get(key);
    if (controller) {
      controller.abort();
      activeControllers.delete(key);
      activePromises.delete(key);
    }
    set((state) => {
      const existing = state.entries[key];
      if (!existing || existing.status === "loaded") return state;
      const next = { ...state.entries };
      delete next[key];
      return { entries: next };
    });
  },

  async start(key, url, options) {
    const current = get().entries[key];
    if (current?.status === "loaded" && current.objectUrl) {
      return current.objectUrl;
    }

    const inflight = activePromises.get(key);
    if (inflight) return inflight;

    const controller = new AbortController();
    activeControllers.set(key, controller);

    const expectedSize = options?.expectedSize ?? 0;

    set((state) => ({
      entries: {
        ...state.entries,
        [key]: {
          status: "loading",
          progress: null,
          loaded: 0,
          total: expectedSize,
          objectUrl: null,
          error: null,
        },
      },
    }));

    const updateProgress = (loaded: number, total: number) => {
      if (controller.signal.aborted) return;
      const progress = total > 0 ? Math.min(1, Math.max(0, loaded / total)) : null;
      set((state) => {
        const prev = state.entries[key];
        if (!prev || prev.status !== "loading") return state;
        return {
          entries: {
            ...state.entries,
            [key]: {
              ...prev,
              loaded,
              total,
              progress,
            },
          },
        };
      });
    };

    const run = (async () => {
      try {
        let objectUrl: string;
        try {
          objectUrl = await streamToObjectUrl(url, controller.signal, expectedSize, updateProgress);
        } catch (primaryError) {
          if (controller.signal.aborted) throw primaryError;
          if (options?.fallbackUrl && options.fallbackUrl !== url) {
            objectUrl = await streamToObjectUrl(
              options.fallbackUrl,
              controller.signal,
              expectedSize,
              updateProgress,
            );
          } else {
            throw primaryError;
          }
        }

        if (controller.signal.aborted) {
          URL.revokeObjectURL(objectUrl);
          return null;
        }

        set((state) => {
          const prev = state.entries[key];
          return {
            entries: {
              ...state.entries,
              [key]: {
                status: "loaded",
                progress: 1,
                loaded: prev?.loaded ?? expectedSize,
                total: prev?.total || prev?.loaded || expectedSize,
                objectUrl,
                error: null,
              },
            },
          };
        });
        return objectUrl;
      } catch (error) {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
          set((state) => {
            const next = { ...state.entries };
            delete next[key];
            return { entries: next };
          });
          return null;
        }
        set((state) => ({
          entries: {
            ...state.entries,
            [key]: {
              status: "error",
              progress: null,
              loaded: 0,
              total: expectedSize,
              objectUrl: null,
              error: error instanceof Error ? error.message : "Failed to load",
            },
          },
        }));
        return null;
      } finally {
        if (activeControllers.get(key) === controller) {
          activeControllers.delete(key);
          activePromises.delete(key);
        }
      }
    })();

    activePromises.set(key, run);
    return run;
  },
}));
