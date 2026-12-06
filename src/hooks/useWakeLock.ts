import { useEffect, useState } from "react";

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request(type: "screen"): Promise<WakeLockSentinelLike>;
  };
}

/**
 * Keeps the TV screen awake during a Jackbox-style game using the Screen Wake Lock API.
 * Automatically re-acquires the lock when the tab returns to foreground visibility.
 */
export function useWakeLock(enabled: boolean): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled || typeof navigator === "undefined") {
      setActive(false);
      return;
    }

    const nav = navigator as unknown as NavigatorWithWakeLock;
    if (!nav.wakeLock || typeof nav.wakeLock.request !== "function") {
      setActive(false);
      return;
    }

    let cancelled = false;
    let sentinel: WakeLockSentinelLike | null = null;

    const requestLock = async () => {
      try {
        const next = await nav.wakeLock!.request("screen");
        if (cancelled) {
          await next.release();
          return;
        }
        sentinel = next;
        setActive(true);
        next.addEventListener?.("release", () => {
          if (!cancelled) setActive(false);
        });
      } catch {
        if (!cancelled) setActive(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && (!sentinel || sentinel.released)) {
        void requestLock();
      }
    };

    void requestLock();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      if (sentinel && !sentinel.released) {
        void sentinel.release().catch(() => {});
      }
      setActive(false);
    };
  }, [enabled]);

  return active;
}
