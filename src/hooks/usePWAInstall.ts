import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallSnapshot {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let initialized = false;
let snapshot: PWAInstallSnapshot = {
  isInstallable: false,
  isInstalled: false,
  isIOS: false,
};
const listeners = new Set<() => void>();

function detectInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return true;
  // iPadOS 13+ reports a desktop Mac user agent but is touch capable.
  return (
    navigator.platform === 'MacIntel' &&
    (navigator as unknown as { maxTouchPoints?: number }).maxTouchPoints !== undefined &&
    (navigator as unknown as { maxTouchPoints: number }).maxTouchPoints > 1
  );
}

function emit() {
  listeners.forEach((listener) => listener());
}

function refreshSnapshot() {
  const next: PWAInstallSnapshot = {
    isInstallable: Boolean(deferredPrompt),
    isInstalled: detectInstalled(),
    isIOS: detectIOS(),
  };
  if (
    next.isInstallable === snapshot.isInstallable &&
    next.isInstalled === snapshot.isInstalled &&
    next.isIOS === snapshot.isIOS
  ) {
    return;
  }
  snapshot = next;
  emit();
}

type WindowWithInstallPrompt = Window & {
  __dcoineBeforeInstallPrompt?: BeforeInstallPromptEvent | null;
};

function readInlinePrompt(): BeforeInstallPromptEvent | null {
  if (typeof window === 'undefined') return null;
  return (window as WindowWithInstallPrompt).__dcoineBeforeInstallPrompt || null;
}

function ensureInit() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // index.html captures the prompt before the bundle executes; fall back to
  // the live event for any prompt fired after load.
  deferredPrompt = readInlinePrompt();
  window.addEventListener('dcoine-beforeinstallprompt', () => {
    deferredPrompt = readInlinePrompt();
    refreshSnapshot();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    (window as WindowWithInstallPrompt).__dcoineBeforeInstallPrompt = null;
    snapshot = { ...snapshot, isInstallable: false, isInstalled: true };
    emit();
  });

  try {
    window
      .matchMedia('(display-mode: standalone)')
      .addEventListener('change', refreshSnapshot);
  } catch {
    // Older browsers may not support matchMedia change listeners here.
  }

  refreshSnapshot();
}

if (typeof window !== 'undefined') ensureInit();

export function usePWAInstall() {
  const [state, setState] = useState<PWAInstallSnapshot>(snapshot);

  useEffect(() => {
    ensureInit();
    const onChange = () => setState(snapshot);
    listeners.add(onChange);
    setState(snapshot);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const promptEvent = deferredPrompt;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      deferredPrompt = null;
      (window as WindowWithInstallPrompt).__dcoineBeforeInstallPrompt = null;
      if (choice.outcome === 'accepted') {
        snapshot = { ...snapshot, isInstallable: false, isInstalled: true };
        emit();
        return true;
      }
      refreshSnapshot();
      return false;
    } catch {
      deferredPrompt = null;
      (window as WindowWithInstallPrompt).__dcoineBeforeInstallPrompt = null;
      refreshSnapshot();
      return false;
    }
  };

  return {
    ...state,
    install,
  };
}
