import type { ClientRole, SessionInfo } from "../types/game";

const SESSION_KEY = "pumproom_dice_session_v2";

export function loadSession(): SessionInfo | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionInfo>;
    if (
      typeof parsed.uid === "string" &&
      typeof parsed.roomCode === "string" &&
      typeof parsed.playerName === "string" &&
      (parsed.mode === "firebase" || parsed.mode === "demo")
    ) {
      const role: ClientRole = parsed.role === "tv" ? "tv" : "player";
      return {
        uid: parsed.uid,
        roomCode: parsed.roomCode,
        playerName: parsed.playerName,
        mode: parsed.mode,
        role,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: SessionInfo): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export function clearSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported platforms (e.g. iOS Safari)
  }
}
