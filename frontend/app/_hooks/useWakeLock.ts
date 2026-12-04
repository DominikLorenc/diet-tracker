"use client";

import { useEffect } from "react";

export function isWakeLockSupported(): boolean {
  return typeof navigator !== "undefined" && "wakeLock" in navigator;
}

// Keeps the screen on while `enabled` is true and the page is visible.
// The browser drops the lock whenever the page is hidden (tab switch,
// app minimized, phone locked), so we request it again on return.
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !isWakeLockSupported()) return;

    let sentinel: WakeLockSentinel | null = null;
    let isCancelled = false;

    const requestLock = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        // Effect was cleaned up while the request was pending
        if (isCancelled) {
          await lock.release();
          return;
        }
        sentinel = lock;
      } catch (err) {
        // e.g. battery saver mode or missing permission — not fatal
        console.warn("Wake lock request failed", err);
      }
    };

    const handleVisibilityChange = () => {
      const hasActiveLock = sentinel !== null && !sentinel.released;
      if (document.visibilityState === "visible" && !hasActiveLock) {
        void requestLock();
      }
    };

    void requestLock();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isCancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      void sentinel?.release();
    };
  }, [enabled]);
}
