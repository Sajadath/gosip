"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { createId } from "@/shared/id";

interface IdentityState {
  name: string;
  clientId: string;
  setName: (name: string) => void;
}

const LEGACY_NAME_KEY = "userName";

export const useIdentity = create<IdentityState>()(
  persist(
    (set) => ({
      name: "",
      clientId: createId(),
      setName: (name) => {
        set({ name: name.trim() });
        try {
          localStorage.setItem(LEGACY_NAME_KEY, name.trim());
        } catch {
          // storage may be unavailable (private mode)
        }
      },
    }),
    {
      name: "gosip-identity",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ name, clientId }) => ({ name, clientId }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<IdentityState>;
        let legacyName = "";
        try {
          legacyName = localStorage.getItem(LEGACY_NAME_KEY)?.trim() ?? "";
        } catch {
          // ignore
        }
        return {
          ...current,
          clientId: saved.clientId || current.clientId,
          name: saved.name || legacyName || current.name,
        };
      },
    },
  ),
);

const subscribeHydration = (callback: () => void) => useIdentity.persist.onFinishHydration(callback);

/** False during SSR and the hydration pass, true once localStorage has been read. */
export function useIdentityReady() {
  return useSyncExternalStore(
    subscribeHydration,
    () => useIdentity.persist.hasHydrated(),
    () => false,
  );
}
