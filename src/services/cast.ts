import { useEffect, useState } from "react";

export const CAST_APP_ID =
  (import.meta.env.VITE_CAST_APP_ID as string | undefined) || "FDED2175";

export const CAST_NAMESPACE = "urn:x-cast:com.pumproom.dice";

export const CAST_SENDER_SCRIPT =
  "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";

export type CastToReceiverMessage =
  | { type: "ATTACH_ROOM"; roomCode: string }
  | { type: "CREATE_TV_ROOM" }
  | { type: "STOP_ROOM" };

export type CastToSenderMessage =
  | { type: "ROOM_READY"; roomCode: string }
  | { type: "RECEIVER_ERROR"; message: string };

export interface CastSenderSnapshot {
  sdkChecked: boolean;
  sdkAvailable: boolean;
  isConnected: boolean;
  isConnecting: boolean;
  deviceName: string | null;
  castRoomCode: string | null;
}

interface CastSessionLike {
  getSessionObj?: () => { receiver?: { friendlyName?: string } };
  getCastDevice?: () => { friendlyName?: string };
  sendMessage: (namespace: string, message: unknown) => Promise<void>;
  addMessageListener: (
    namespace: string,
    listener: (namespace: string, message: string) => void,
  ) => void;
  removeMessageListener?: (
    namespace: string,
    listener: (namespace: string, message: string) => void,
  ) => void;
}

interface CastContextLike {
  setOptions: (options: {
    receiverApplicationId: string;
    autoJoinPolicy: string;
  }) => void;
  getCastState: () => string;
  getCurrentSession: () => CastSessionLike | null;
  requestSession: () => Promise<unknown>;
  endCurrentSession: (stopCasting: boolean) => void;
  addEventListener: (
    type: string,
    handler: (event: { castState?: string; sessionState?: string }) => void,
  ) => void;
}

interface CastGlobalWindow extends Window {
  __onGCastApiAvailable?: (isAvailable: boolean) => void;
  cast?: {
    framework?: {
      CastContext: { getInstance: () => CastContextLike };
      CastContextEventType: {
        CAST_STATE_CHANGED: string;
        SESSION_STATE_CHANGED: string;
      };
      CastState: {
        NO_DEVICES_AVAILABLE: string;
        NOT_CONNECTED: string;
        CONNECTING: string;
        CONNECTED: string;
      };
      SessionState: {
        SESSION_STARTED: string;
        SESSION_RESUMED: string;
        SESSION_ENDED: string;
      };
    };
  };
  chrome?: {
    cast?: {
      AutoJoinPolicy: {
        ORIGIN_SCOPED: string;
      };
    };
  };
}

let initialized = false;
let snapshot: CastSenderSnapshot = {
  sdkChecked: false,
  sdkAvailable: false,
  isConnected: false,
  isConnecting: false,
  deviceName: null,
  castRoomCode: null,
};

const stateListeners = new Set<(next: CastSenderSnapshot) => void>();
const messageWaiters = new Set<(msg: CastToSenderMessage) => void>();
let attachedSession: CastSessionLike | null = null;

function emitSnapshot(patch: Partial<CastSenderSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  stateListeners.forEach((cb) => cb(snapshot));
}

function handleIncomingCastMessage(_ns: string, raw: string): void {
  try {
    const parsed = JSON.parse(raw) as CastToSenderMessage;
    if (parsed.type === "ROOM_READY" && parsed.roomCode) {
      emitSnapshot({ castRoomCode: parsed.roomCode });
    }
    messageWaiters.forEach((waiter) => waiter(parsed));
  } catch {
    // Ignore malformed messages
  }
}

function syncFromContext(): void {
  const win = window as CastGlobalWindow;
  const fw = win.cast?.framework;
  if (!fw) return;

  const ctx = fw.CastContext.getInstance();
  const castState = ctx.getCastState();
  const session = ctx.getCurrentSession();

  if (session && session !== attachedSession) {
    attachedSession = session;
    try {
      session.addMessageListener(CAST_NAMESPACE, handleIncomingCastMessage);
    } catch {
      // Listener may already be attached
    }
  } else if (!session && attachedSession) {
    attachedSession = null;
  }

  const deviceName =
    session?.getCastDevice?.()?.friendlyName ??
    session?.getSessionObj?.()?.receiver?.friendlyName ??
    null;

  const isConnected = castState === fw.CastState.CONNECTED && Boolean(session);
  const isConnecting = castState === fw.CastState.CONNECTING;

  emitSnapshot({
    sdkChecked: true,
    sdkAvailable: true,
    isConnected,
    isConnecting,
    deviceName,
    castRoomCode: isConnected ? snapshot.castRoomCode : null,
  });
}

function setupCastContext(): void {
  const win = window as CastGlobalWindow;
  const fw = win.cast?.framework;
  const chromeCast = win.chrome?.cast;
  if (!fw || !chromeCast) return;

  const ctx = fw.CastContext.getInstance();
  ctx.setOptions({
    receiverApplicationId: CAST_APP_ID,
    autoJoinPolicy: chromeCast.AutoJoinPolicy.ORIGIN_SCOPED,
  });

  ctx.addEventListener(fw.CastContextEventType.CAST_STATE_CHANGED, () => {
    syncFromContext();
  });
  ctx.addEventListener(fw.CastContextEventType.SESSION_STATE_CHANGED, () => {
    syncFromContext();
  });

  syncFromContext();
}

export function initCastSender(): void {
  if (typeof window === "undefined" || initialized) return;
  if (window.location.pathname.startsWith("/cast-receiver")) return;
  initialized = true;

  const win = window as CastGlobalWindow;
  if (win.cast?.framework && win.chrome?.cast) {
    setupCastContext();
    return;
  }

  win.__onGCastApiAvailable = (isAvailable: boolean) => {
    if (!isAvailable) {
      emitSnapshot({ sdkChecked: true, sdkAvailable: false });
      return;
    }
    setupCastContext();
  };

  if (!document.querySelector(`script[src="${CAST_SENDER_SCRIPT}"]`)) {
    const script = document.createElement("script");
    script.src = CAST_SENDER_SCRIPT;
    script.async = true;
    script.onerror = () => {
      emitSnapshot({ sdkChecked: true, sdkAvailable: false });
    };
    document.head.appendChild(script);
  }
}

export function isCastCancelError(err: unknown): boolean {
  if (err === "cancel") return true;
  if (err && typeof err === "object") {
    const rec = err as { code?: string; message?: string };
    if (rec.code === "cancel" || rec.message === "cancel") return true;
  }
  return false;
}

async function ensureCastSession(): Promise<CastSessionLike> {
  const win = window as CastGlobalWindow;
  const fw = win.cast?.framework;
  if (!fw) {
    throw new Error("Chromecast is not supported in this browser.");
  }

  const ctx = fw.CastContext.getInstance();
  let session = ctx.getCurrentSession();
  if (!session) {
    await ctx.requestSession();
    syncFromContext();
    session = ctx.getCurrentSession();
  }
  if (!session) {
    throw new Error("Could not connect to Chromecast.");
  }
  return session;
}

export async function castRoomToTv(roomCode: string): Promise<boolean> {
  try {
    const session = await ensureCastSession();
    const payload: CastToReceiverMessage = { type: "ATTACH_ROOM", roomCode };
    await session.sendMessage(CAST_NAMESPACE, payload);
    emitSnapshot({ castRoomCode: roomCode });
    return true;
  } catch (err) {
    if (isCastCancelError(err)) return false;
    throw err instanceof Error
      ? err
      : new Error("Failed to send room to Chromecast.");
  }
}

export async function createAndCastTvRoom(): Promise<string | null> {
  let session: CastSessionLike;
  try {
    session = await ensureCastSession();
  } catch (err) {
    if (isCastCancelError(err)) return null;
    throw err instanceof Error
      ? err
      : new Error("Failed to connect to Chromecast.");
  }

  let cleanupWaiter: (() => void) | undefined;
  const responsePromise = new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      messageWaiters.delete(onMessage);
      reject(new Error("Chromecast TV stage took too long to respond."));
    }, 15000);

    const onMessage = (msg: CastToSenderMessage) => {
      if (msg.type === "ROOM_READY") {
        window.clearTimeout(timer);
        messageWaiters.delete(onMessage);
        resolve(msg.roomCode);
      } else if (msg.type === "RECEIVER_ERROR") {
        window.clearTimeout(timer);
        messageWaiters.delete(onMessage);
        reject(new Error(msg.message));
      }
    };

    cleanupWaiter = () => {
      window.clearTimeout(timer);
      messageWaiters.delete(onMessage);
    };

    messageWaiters.add(onMessage);
  });

  const payload: CastToReceiverMessage = { type: "CREATE_TV_ROOM" };
  try {
    await session.sendMessage(CAST_NAMESPACE, payload);
  } catch (err) {
    cleanupWaiter?.();
    throw err;
  }
  return responsePromise;
}

export function stopCasting(): void {
  const win = window as CastGlobalWindow;
  const fw = win.cast?.framework;
  if (!fw) return;
  try {
    fw.CastContext.getInstance().endCurrentSession(true);
  } catch {
    // Ignore disconnect errors
  }
  emitSnapshot({
    isConnected: false,
    isConnecting: false,
    deviceName: null,
    castRoomCode: null,
  });
}

export function useCastSender(enabled = true): CastSenderSnapshot {
  const [state, setState] = useState<CastSenderSnapshot>(snapshot);

  useEffect(() => {
    if (!enabled) return;
    stateListeners.add(setState);
    setState(snapshot);
    initCastSender();
    return () => {
      stateListeners.delete(setState);
    };
  }, [enabled]);

  return state;
}
