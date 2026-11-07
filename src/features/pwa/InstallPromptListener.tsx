"use client";

import { useEffect } from "react";
import { useInstallPrompt, type BeforeInstallPromptEvent } from "./store";

export default function InstallPromptListener() {
  const setDeferred = useInstallPrompt((state) => state.setDeferred);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setDeferred(null);

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [setDeferred]);

  return null;
}
