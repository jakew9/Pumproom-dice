import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Anchor, Cast } from "lucide-react";
import { DEFAULT_SETTINGS, isRoomController, normalizeRoomCode } from "../game/rules";
import { getRoomService, isFirebaseConfigured } from "../services";
import {
  CAST_NAMESPACE,
  type CastToReceiverMessage,
  type CastToSenderMessage,
} from "../services/cast";
import type { GameSettings, Room } from "../types/game";
import { DieSvg } from "./DieSvg";
import { PirateBackdrop } from "./PirateUi";
import { RulesModal } from "./RulesModal";
import { TvStage } from "./TvStage";

const CAST_RECEIVER_SCRIPT =
  "https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js";

interface CastReceiverContextLike {
  addCustomMessageListener: (
    namespace: string,
    listener: (event: { senderId?: string; data: unknown }) => void,
  ) => void;
  sendCustomMessage: (
    namespace: string,
    senderId: string | undefined,
    message: unknown,
  ) => void;
  start: (options?: unknown) => void;
}

interface CastReceiverGlobalWindow extends Window {
  cast?: {
    framework?: {
      CastReceiverContext: { getInstance: () => CastReceiverContextLike };
      CastReceiverOptions: new () => {
        disableIdleTimeout?: boolean;
        customNamespaces?: Record<string, string>;
      };
      system: {
        MessageType: { JSON: string };
      };
    };
  };
}

let receiverStarted = false;

/**
 * Custom Google Cast Web Receiver hosted at /cast-receiver (App ID: FDED2175).
 * Listens for room assignments over urn:x-cast:com.pumproom.dice and renders TvStage.
 */
export function CastReceiver() {
  const service = useMemo(
    () => getRoomService(isFirebaseConfigured ? "firebase" : "demo"),
    [],
  );

  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [tvUid, setTvUid] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [statusText, setStatusText] = useState(
    "Summonin' the Captain's Cabin on yer TV...",
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const activeRoomRef = useRef<{ roomCode: string; uid: string } | null>(null);
  useEffect(() => {
    activeRoomRef.current = roomCode && tvUid ? { roomCode, uid: tvUid } : null;
  }, [roomCode, tvUid]);

  // Support optional ?room=CODE query parameter for quick testing
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawCode = new URLSearchParams(window.location.search).get("room") ?? "";
    const clean = normalizeRoomCode(rawCode);
    if (clean.length !== 4) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await service.joinAsTv(clean);
        if (cancelled) return;
        setTvUid(res.uid);
        setRoomCode(res.roomCode);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not attach TV stage.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [service]);

  // Load Cast CAF Receiver SDK and start listening for sender messages
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    const startReceiver = () => {
      if (cancelled || receiverStarted) return;
      const win = window as CastReceiverGlobalWindow;
      const fw = win.cast?.framework;
      if (!fw) return;
      receiverStarted = true;

      const context = fw.CastReceiverContext.getInstance();

      const sendReply = (senderId: string | undefined, msg: CastToSenderMessage) => {
        try {
          context.sendCustomMessage(CAST_NAMESPACE, senderId, msg);
        } catch {
          // Ignore sender disconnect
        }
      };

      context.addCustomMessageListener(CAST_NAMESPACE, (event) => {
        void (async () => {
          let payload: CastToReceiverMessage | null = null;
          try {
            payload =
              typeof event.data === "string"
                ? (JSON.parse(event.data) as CastToReceiverMessage)
                : (event.data as CastToReceiverMessage);
          } catch {
            return;
          }
          if (!payload || typeof payload !== "object") return;

          if (payload.type === "STOP_ROOM") {
            setRoomCode(null);
            setRoom(null);
            setStatusText("Cast table dismissed — awaitin' next ship seal...");
            return;
          }

          if (payload.type === "ATTACH_ROOM") {
            const clean = normalizeRoomCode(payload.roomCode);
            if (clean.length !== 4) {
              sendReply(event.senderId, {
                type: "RECEIVER_ERROR",
                message: "Invalid room code sent to TV.",
              });
              return;
            }
            setError(null);
            setStatusText(`Boardin' Ship ${clean}...`);
            try {
              const res = await service.joinAsTv(clean);
              if (cancelled) return;
              setTvUid(res.uid);
              setRoomCode(res.roomCode);
              sendReply(event.senderId, { type: "ROOM_READY", roomCode: res.roomCode });
            } catch (err) {
              const msg =
                err instanceof Error ? err.message : `Could not open room ${clean}.`;
              if (!cancelled) setError(msg);
              sendReply(event.senderId, { type: "RECEIVER_ERROR", message: msg });
            }
            return;
          }

          if (payload.type === "CREATE_TV_ROOM") {
            if (activeRoomRef.current) {
              sendReply(event.senderId, {
                type: "ROOM_READY",
                roomCode: activeRoomRef.current.roomCode,
              });
              return;
            }
            setError(null);
            setStatusText("Mintin' new ship seal on TV...");
            try {
              const res = await service.createTvRoom();
              if (cancelled) return;
              setTvUid(res.uid);
              setRoomCode(res.roomCode);
              sendReply(event.senderId, { type: "ROOM_READY", roomCode: res.roomCode });
            } catch (err) {
              const msg =
                err instanceof Error ? err.message : "Could not create room on TV.";
              if (!cancelled) setError(msg);
              sendReply(event.senderId, { type: "RECEIVER_ERROR", message: msg });
            }
          }
        })();
      });

      const options = new fw.CastReceiverOptions();
      options.disableIdleTimeout = true;
      options.customNamespaces = {
        [CAST_NAMESPACE]: fw.system.MessageType.JSON,
      };
      context.start(options);
      setStatusText("Captain's Cabin ready — awaitin' yer crew from Chrome...");
    };

    const win = window as CastReceiverGlobalWindow;
    if (win.cast?.framework) {
      startReceiver();
      return () => {
        cancelled = true;
      };
    }

    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${CAST_RECEIVER_SCRIPT}"]`,
    );
    if (!script) {
      script = document.createElement("script");
      script.src = CAST_RECEIVER_SCRIPT;
      script.async = true;
      document.head.appendChild(script);
    }

    const onLoad = () => startReceiver();
    const onError = () => {
      if (!cancelled) {
        setStatusText("Opened outside Chromecast — attach a ?room=CODE link or Cast from Chrome.");
      }
    };

    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);
    return () => {
      cancelled = true;
      script?.removeEventListener("load", onLoad);
      script?.removeEventListener("error", onError);
    };
  }, [service]);

  // Subscribe to attached room
  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      return;
    }
    const unsub = service.subscribeRoom(
      roomCode,
      (nextRoom) => {
        if (!nextRoom) {
          setRoom(null);
          setRoomCode(null);
          setStatusText("That table was scuttled — awaitin' next ship seal...");
          return;
        }
        setRoom(nextRoom);
      },
      (err) => {
        setError(err.message || "Lost connection to room.");
      },
    );
    return unsub;
  }, [roomCode, service]);

  // Drive bots if this Chromecast receiver owns tvHostUid
  useEffect(() => {
    if (!room || !tvUid) return;
    service.syncBots?.(room, tvUid);
  }, [room, tvUid, service]);

  useEffect(() => {
    if (!roomCode) return;
    return () => {
      service.stopBots?.(roomCode);
    };
  }, [roomCode, service]);

  const runAction = useCallback(async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }, []);

  const handleLeaveTv = useCallback(async () => {
    if (roomCode && tvUid) {
      try {
        await service.leaveRoom(roomCode, tvUid);
      } catch {
        // Ignore cleanup failure
      }
    }
    setRoomCode(null);
    setRoom(null);
    setStatusText("Captain's Cabin ready — awaitin' next ship seal...");
  }, [roomCode, tvUid, service]);

  return (
    <div className="theme-pirate relative min-h-[100dvh] bg-studio-bg text-parchment">
      <PirateBackdrop variant="cabin" />

      {room && tvUid ? (
        <TvStage
          room={room}
          mode={service.mode}
          canControl={isRoomController(room, tvUid)}
          onStartGame={() =>
            runAction(() => service.startGame(room.roomCode, tvUid))
          }
          onUpdateSettings={(settings: GameSettings) =>
            runAction(() => service.updateSettings(room.roomCode, tvUid, settings))
          }
          onAddBot={() => runAction(() => service.addBot(room.roomCode, tvUid))}
          onKickPlayer={(targetUid) =>
            runAction(() => service.kickPlayer(room.roomCode, tvUid, targetUid))
          }
          onSkipAfkTurn={() =>
            runAction(() => service.skipAfkTurn(room.roomCode, tvUid))
          }
          onAdvanceAfterReveal={() =>
            runAction(() => service.advanceAfterReveal(room.roomCode, tvUid))
          }
          onPlayAgain={() =>
            runAction(() => service.playAgain(room.roomCode, tvUid))
          }
          onExitTv={handleLeaveTv}
          onOpenRules={() => setRulesOpen(true)}
          busy={busy}
        />
      ) : (
        <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-center px-8 text-center select-none">
          <div className="driftwood-card !border-amber-500/45 max-w-2xl w-full rounded-3xl p-10 space-y-6">
            <div className="flex items-center justify-center gap-3">
              <div className="-rotate-6">
                <DieSvg value={1} size="lg" wildOneAccent />
              </div>
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/20 border border-amber-400/50 text-amber-400 shadow-glow">
                <Anchor className="w-8 h-8" />
              </span>
              <div className="rotate-6">
                <DieSvg value={6} size="lg" />
              </div>
            </div>

            <div>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-sky-300/85">
                The Pump Room · Chromecast Receiver
              </p>
              <h1 className="mt-2 font-pirate text-6xl gold-leaf">
                Liar&apos;s Dice
              </h1>
              <p className="mt-3 text-base text-slate-300 flex items-center justify-center gap-2">
                <Cast className="w-4 h-4 text-sky-400 shrink-0" />
                <span>{statusText}</span>
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/45 bg-[#2a0710]/90 px-4 py-3 text-sm text-red-100">
                {error}
              </div>
            )}

            <p className="font-mono text-xs text-slate-400">
              Open <span className="text-amber-300">play.pumproom.democrat/liars-dice</span>{" "}
              in Chrome and click <span className="text-sky-300">Cast to TV</span>.
            </p>
          </div>
        </div>
      )}

      <RulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        settings={room?.settings ?? DEFAULT_SETTINGS}
      />
    </div>
  );
}
