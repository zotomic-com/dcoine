"use client";

import { useEffect } from "react";

declare global {
  interface Window {
    deferredPrompt?: BeforeInstallPromptEvent | null;
  }
  interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  }
}

export default function RegisterSW() {
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/sw.js")
          .then((registration) => {
            console.log("D Coin SW registered with scope:", registration.scope);
          })
          .catch((error) => {
            console.warn("D Coin SW registration failed:", error);
          });
      });

      const handleBeforeInstall = (e: Event) => {
        e.preventDefault();
        window.deferredPrompt = e as BeforeInstallPromptEvent;
        window.dispatchEvent(new Event("dcoin-pwa-installable"));
      };

      window.addEventListener("beforeinstallprompt", handleBeforeInstall);
      return () => {
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      };
    }
  }, []);

  return null;
}
