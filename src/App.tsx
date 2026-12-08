import { useCallback, useEffect, useMemo, useState } from "react";
import { CastReceiver } from "./components/CastReceiver";
import { GameTable } from "./components/GameTable";
import { GamesHub } from "./components/GamesHub";
import { LandingScreen } from "./components/LandingScreen";
import { LobbyScreen } from "./components/LobbyScreen";
import { PirateBackdrop } from "./components/PirateUi";
import { RulesModal } from "./components/RulesModal";
import { TvStage } from "./components/TvStage";
import { WinnerScreen } from "./components/WinnerScreen";
import { DEFAULT_SETTINGS, isRoomController, normalizeRoomCode } from "./game/rules";
import { parseLocationRoute } from "./game/routing";
import { getRoomService, isFirebaseConfigured } from "./services";
import {
  castRoomToTv,
  createAndCastTvRoom,
  stopCasting,
  useCastSender,
} from "./services/cast";
import { clearSession, loadSession, saveSession } from "./services/session";
import type {
  ChallengeType,
  ClientRole,
  DieFace,
  GameSettings,
  PlayerHand,
  Room,
  SessionInfo,
} from "./types/game";

type ActivePage = "hub" | "liars-dice";

function isCastReceiverLocation(): boolean {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  return path === "/cast-receiver" || path.startsWith("/cast-receiver/");
}

function getUrlParams(): { roomCode: string; role: ClientRole | null } {
  if (typeof window === "undefined") return { roomCode: "", role: null };
  const parsed = parseLocationRoute(
    window.location.pathname,
    window.location.search,
  );
  return { roomCode: parsed.roomCode, role: parsed.role };
}

function getPageFromLocation(hasSavedSession: boolean): ActivePage {
  if (typeof window === "undefined") return "hub";
  const parsed = parseLocationRoute(
    window.location.pathname,
    window.location.search,
  );
  if (parsed.page === "liars-dice") return "liars-dice";
  if (hasSavedSession) return "liars-dice";
  return "hub";
}

function updateUrlRoomState(roomCode: string | null, role?: ClientRole): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (roomCode && role === "tv") {
    url.pathname = `/tv/${roomCode}`;
    url.searchParams.delete("room");
    url.searchParams.delete("role");
  } else if (roomCode) {
    url.pathname = "/liars-dice";
    url.searchParams.set("room", roomCode);
    url.searchParams.delete("role");
  } else {
    url.pathname = "/liars-dice";
    url.searchParams.delete("room");
    url.searchParams.delete("role");
  }
  window.history.replaceState({}, "", url.toString());
}

export function App() {
  if (isCastReceiverLocation()) {
    return <CastReceiver />;
  }
  return <ArcadeApp />;
}

function ArcadeApp() {
  const initialUrl = useMemo(() => getUrlParams(), []);
  const savedSession = useMemo(() => loadSession(), []);
  const castState = useCastSender(isFirebaseConfigured);

  const [activePage, setActivePage] = useState<ActivePage>(() =>
    getPageFromLocation(Boolean(savedSession)),
  );
  const [joinCodePrefill, setJoinCodePrefill] = useState<string>(
    initialUrl.roomCode,
  );

  const [mode, setMode] = useState<"firebase" | "demo">(
    savedSession?.mode === "demo"
      ? "demo"
      : savedSession?.mode === "firebase" && isFirebaseConfigured
        ? "firebase"
        : isFirebaseConfigured
          ? "firebase"
          : "demo",
  );

  const [session, setSession] = useState<SessionInfo | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [myPrivateHand, setMyPrivateHand] = useState<PlayerHand | null>(null);
  const [reconnecting, setReconnecting] = useState<boolean>(
    Boolean(savedSession) || initialUrl.role === "tv",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const service = useMemo(() => getRoomService(mode), [mode]);

  useEffect(() => {
    const handlePopState = () => {
      const next = getUrlParams();
      setJoinCodePrefill(next.roomCode);
      setActivePage(getPageFromLocation(false));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigateToHub = useCallback(() => {
    setError(null);
    setJoinCodePrefill("");
    setActivePage("hub");
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/");
    }
  }, []);

  const navigateToLiarsDice = useCallback((prefillCode?: string) => {
    const clean = prefillCode ? normalizeRoomCode(prefillCode) : "";
    setError(null);
    setJoinCodePrefill(clean);
    setActivePage("liars-dice");
    if (typeof window !== "undefined") {
      const nextUrl = clean ? `/liars-dice?room=${clean}` : "/liars-dice";
      window.history.pushState({}, "", nextUrl);
    }
  }, []);

  // Seamless reconnect on page refresh (both TV Stage and Phone Controller)
  // OR direct /tv, /tv/CODE, or ?room=CODE&role=tv launch!
  useEffect(() => {
    let cancelled = false;
    const stored = loadSession();

    // Case 1: Explicit TV route (/tv, /tv/CODE, or ?room=CODE&role=tv)
    if (initialUrl.role === "tv") {
      const hasCode = initialUrl.roomCode.length === 4;
      const tvMode =
        stored && (!hasCode || stored.roomCode === initialUrl.roomCode)
          ? stored.mode
          : isFirebaseConfigured
            ? "firebase"
            : "demo";
      const svc = getRoomService(tvMode);
      (async () => {
        try {
          let result: { roomCode: string; uid: string };
          if (hasCode) {
            result = await svc.joinAsTv(
              initialUrl.roomCode,
              stored?.role === "tv" && stored.roomCode === initialUrl.roomCode
                ? stored.uid
                : undefined,
            );
          } else if (stored?.role === "tv" && stored.roomCode) {
            try {
              result = await svc.joinAsTv(stored.roomCode, stored.uid);
            } catch {
              clearSession();
              result = await svc.createTvRoom();
            }
          } else {
            clearSession();
            result = await svc.createTvRoom();
          }

          if (cancelled) return;
          const nextSession: SessionInfo = {
            uid: result.uid,
            roomCode: result.roomCode,
            playerName: "TV Stage",
            mode: tvMode,
            role: "tv",
          };
          saveSession(nextSession);
          setMode(tvMode);
          setSession(nextSession);
          setActivePage("liars-dice");
          updateUrlRoomState(result.roomCode, "tv");
        } catch (err) {
          if (!cancelled) {
            setError(
              err instanceof Error ? err.message : "Could not attach TV stage.",
            );
          }
        } finally {
          if (!cancelled) setReconnecting(false);
        }
      })();

      return () => {
        cancelled = true;
      };
    }

    // Case 2: Reconnect saved session from sessionStorage
    if (!stored) {
      setReconnecting(false);
      return;
    }

    // If the user explicitly clicked a different ?room=CODE invite link, skip old session
    if (initialUrl.roomCode && initialUrl.roomCode !== stored.roomCode) {
      clearSession();
      setReconnecting(false);
      return;
    }

    if (stored.mode === "firebase" && !isFirebaseConfigured) {
      clearSession();
      setReconnecting(false);
      return;
    }

    const svc = getRoomService(stored.mode);
    (async () => {
      try {
        const result =
          stored.role === "tv"
            ? await svc.joinAsTv(stored.roomCode, stored.uid)
            : await svc.joinRoom(stored.roomCode, stored.playerName, stored.uid);
        if (cancelled) return;
        const nextSession: SessionInfo = {
          uid: result.uid,
          roomCode: result.roomCode,
          playerName: stored.playerName,
          mode: stored.mode,
          role: stored.role,
        };
        saveSession(nextSession);
        setMode(stored.mode);
        setSession(nextSession);
        setActivePage("liars-dice");
        updateUrlRoomState(result.roomCode, stored.role);
      } catch {
        if (!cancelled) {
          clearSession();
        }
      } finally {
        if (!cancelled) {
          setReconnecting(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialUrl.roomCode, initialUrl.role]);

  // Subscribe to public room document (used by both TV Stage & Phone Controller)
  useEffect(() => {
    if (!session) {
      setRoom(null);
      setMyPrivateHand(null);
      return;
    }

    const svc = getRoomService(session.mode);
    const unsub = svc.subscribeRoom(
      session.roomCode,
      (nextRoom) => {
        if (!nextRoom) {
          clearSession();
          setSession(null);
          setRoom(null);
          setMyPrivateHand(null);
          setError("That room was closed.");
          updateUrlRoomState(null);
          return;
        }
        // If phone player was removed in lobby, return to landing
        if (session.role === "player" && !nextRoom.players[session.uid]) {
          clearSession();
          setSession(null);
          setRoom(null);
          setMyPrivateHand(null);
          setError("You were removed from the room.");
          updateUrlRoomState(null);
          return;
        }
        setRoom(nextRoom);
      },
      (err) => {
        setError(err.message || "Lost connection to room.");
      },
    );

    return unsub;
  }, [session]);

  // STRICT PRIVACY: Only Phone Controllers subscribe to their OWN privateHands/{uid}.
  // The TV Stage NEVER subscribes to privateHands.
  useEffect(() => {
    if (!session || session.role !== "player" || !room || room.status === "lobby") {
      setMyPrivateHand(null);
      return;
    }

    const svc = getRoomService(session.mode);
    const unsub = svc.subscribeMyPrivateHand(
      session.roomCode,
      session.uid,
      (hand) => setMyPrivateHand(hand),
      () => {
        // Ignore transient permission transitions
      },
    );

    return unsub;
  }, [session, room?.roomCode, room?.status]);

  // Auto-copy private hand to public room.revealedHands ONLY when roundPhase === "reveal"
  useEffect(() => {
    if (
      !session ||
      session.role !== "player" ||
      !room ||
      room.status !== "playing" ||
      room.roundPhase !== "reveal"
    ) {
      return;
    }

    const me = room.players[session.uid];
    if (!me || me.diceCount <= 0) return;

    const alreadyPublished =
      room.revealedHands?.[session.uid]?.roundNumber === room.roundNumber;
    if (alreadyPublished) return;

    const svc = getRoomService(session.mode);
    void svc.publishMyRevealedHand(session.roomCode, session.uid).catch(() => {
      // Retry will trigger automatically on next snapshot if needed
    });
  }, [
    session,
    room?.roomCode,
    room?.status,
    room?.roundPhase,
    room?.roundNumber,
    room?.revealedHands,
    room?.players,
  ]);

  // Orchestrate computer players from the room controller (TV host or VIP/host phone)
  useEffect(() => {
    if (!session || !room) return;
    const svc = getRoomService(session.mode);
    svc.syncBots?.(room, session.uid);
  }, [session, room]);

  // Cancel pending computer player timers when leaving a room or unmounting
  useEffect(() => {
    if (!session) return;
    const svc = getRoomService(session.mode);
    const { roomCode } = session;
    return () => {
      svc.stopBots?.(roomCode);
    };
  }, [session]);

  // Presence updates for phone controllers
  useEffect(() => {
    if (!session || session.role !== "player") return;
    const svc = getRoomService(session.mode);

    const handleVisibility = () => {
      void svc.setConnected(
        session.roomCode,
        session.uid,
        document.visibilityState === "visible",
      );
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [session]);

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

  const handleHostOnTv = async () => {
    await runAction(async () => {
      const { roomCode, uid } = await service.createTvRoom();
      const nextSession: SessionInfo = {
        uid,
        roomCode,
        playerName: "TV Stage",
        mode: service.mode,
        role: "tv",
      };
      saveSession(nextSession);
      setSession(nextSession);
      updateUrlRoomState(roomCode, "tv");
    });
  };

  const handleCastNewTable = async () => {
    await runAction(async () => {
      if (!isFirebaseConfigured) {
        throw new Error("Live Firebase config is required for Chromecast.");
      }
      if (mode !== "firebase") {
        setMode("firebase");
      }
      const createdCode = await createAndCastTvRoom();
      if (!createdCode) return;
      setJoinCodePrefill(createdCode);
      setActivePage("liars-dice");
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", `/liars-dice?room=${createdCode}`);
      }
    });
  };

  const handleCastRoom = async (roomCode: string) => {
    await runAction(async () => {
      await castRoomToTv(roomCode);
    });
  };

  const handleCreateRoom = async (playerName: string, botCount = 0) => {
    await runAction(async () => {
      const { roomCode, uid } = await service.createRoom(playerName);
      const safeCount = Math.max(0, Math.min(7, botCount));
      for (let i = 0; i < safeCount; i++) {
        await service.addBot(roomCode, uid);
      }
      const nextSession: SessionInfo = {
        uid,
        roomCode,
        playerName,
        mode: service.mode,
        role: "player",
      };
      saveSession(nextSession);
      setSession(nextSession);
      updateUrlRoomState(roomCode, "player");
    });
  };

  const handlePlaySolo = async (playerName: string, botCount: number) => {
    await runAction(async () => {
      const { roomCode, uid } = await service.createRoom(playerName);
      const safeCount = Math.max(1, Math.min(7, botCount));
      for (let i = 0; i < safeCount; i++) {
        await service.addBot(roomCode, uid);
      }
      const nextSession: SessionInfo = {
        uid,
        roomCode,
        playerName,
        mode: service.mode,
        role: "player",
      };
      saveSession(nextSession);
      setSession(nextSession);
      updateUrlRoomState(roomCode, "player");
    });
  };

  const handleJoinRoom = async (roomCode: string, playerName: string) => {
    await runAction(async () => {
      const { roomCode: joinedCode, uid } = await service.joinRoom(
        roomCode,
        playerName,
      );
      const nextSession: SessionInfo = {
        uid,
        roomCode: joinedCode,
        playerName,
        mode: service.mode,
        role: "player",
      };
      saveSession(nextSession);
      setSession(nextSession);
      updateUrlRoomState(joinedCode, "player");
    });
  };

  const handleLeaveRoom = async () => {
    if (!session) return;
    const svc = getRoomService(session.mode);
    const { roomCode, uid } = session;
    clearSession();
    setSession(null);
    setRoom(null);
    setMyPrivateHand(null);
    updateUrlRoomState(null);
    try {
      await svc.leaveRoom(roomCode, uid);
    } catch {
      // Already navigated out
    }
  };

  const activeService = session ? getRoomService(session.mode) : service;
  const isPirateTheme = activePage === "liars-dice" || Boolean(session);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("theme-pirate", isPirateTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", isPirateTheme ? "#060b0a" : "#080a0f");
    }
    return () => {
      document.documentElement.classList.remove("theme-pirate");
    };
  }, [isPirateTheme]);

  return (
    <div
      className={`relative min-h-[100dvh] bg-studio-bg ${
        isPirateTheme ? "theme-pirate text-parchment" : "text-[#f3f6fc]"
      }`}
    >
      {isPirateTheme ? (
        <PirateBackdrop variant={session?.role === "tv" ? "cabin" : "sea"} />
      ) : (
        <div className="studio-backdrop" aria-hidden="true">
          <div className="studio-glow-amber" />
          <div className="studio-glow-cyan" />
        </div>
      )}

      {/* Floating Error Toast inside room views */}
      {session && error && (
        <div className="fixed top-3 inset-x-4 z-40 max-w-md mx-auto">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/45 bg-[#2a0710]/95 backdrop-blur-md px-4 py-2.5 text-xs text-red-100 shadow-lg">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-mono text-[10px] uppercase text-red-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {reconnecting ? (
        <div className="relative z-10 flex min-h-[100dvh] items-center justify-center px-4">
          <div className="driftwood-card rounded-2xl px-7 py-6 text-center">
            <p className="font-pirate text-2xl gold-leaf">
              Reboardin&apos; the Ship...
            </p>
            <p className="mt-1 text-xs text-slate-300">
              Summonin&apos; yer seat and cursed bone cup
            </p>
          </div>
        </div>
      ) : !session || !room ? (
        activePage === "hub" ? (
          <GamesHub
            firebaseAvailable={isFirebaseConfigured}
            onPlayLiarsDice={navigateToLiarsDice}
          />
        ) : (
          <LandingScreen
            initialJoinCode={joinCodePrefill}
            initialName={
              savedSession?.role === "player" ? savedSession.playerName : ""
            }
            mode={mode}
            firebaseAvailable={isFirebaseConfigured}
            onModeChange={(nextMode) => {
              setError(null);
              setMode(nextMode);
            }}
            onHostOnTv={handleHostOnTv}
            onCastToTv={handleCastNewTable}
            onStopCast={stopCasting}
            castState={castState}
            onCreateRoom={handleCreateRoom}
            onPlaySolo={handlePlaySolo}
            onJoinRoom={handleJoinRoom}
            onBackToHub={navigateToHub}
            error={error}
            busy={busy}
          />
        )
      ) : session.role === "tv" ? (
        /* STRICT 16:9 TV HOST STAGE VIEW */
        <TvStage
          room={room}
          mode={session.mode}
          canControl={isRoomController(room, session.uid)}
          onStartGame={() =>
            runAction(() => activeService.startGame(room.roomCode, session.uid))
          }
          onUpdateSettings={(settings: GameSettings) =>
            runAction(() =>
              activeService.updateSettings(room.roomCode, session.uid, settings),
            )
          }
          onAddBot={() =>
            runAction(() => activeService.addBot(room.roomCode, session.uid))
          }
          onKickPlayer={(targetUid) =>
            runAction(() =>
              activeService.kickPlayer(room.roomCode, session.uid, targetUid),
            )
          }
          onSkipAfkTurn={() =>
            runAction(() => activeService.skipAfkTurn(room.roomCode, session.uid))
          }
          onAdvanceAfterReveal={() =>
            runAction(() =>
              activeService.advanceAfterReveal(room.roomCode, session.uid),
            )
          }
          onPlayAgain={() =>
            runAction(() => activeService.playAgain(room.roomCode, session.uid))
          }
          onCastToTv={
            session.mode === "firebase" && castState.sdkAvailable
              ? () => handleCastRoom(room.roomCode)
              : undefined
          }
          onStopCast={stopCasting}
          castState={castState}
          onExitTv={handleLeaveRoom}
          onOpenRules={() => setRulesOpen(true)}
          busy={busy}
        />
      ) : room.status === "lobby" ? (
        /* PHONE CONTROLLER: LOBBY */
        <LobbyScreen
          room={room}
          uid={session.uid}
          mode={session.mode}
          onStartGame={() =>
            runAction(() => activeService.startGame(room.roomCode, session.uid))
          }
          onLeaveRoom={handleLeaveRoom}
          onKickPlayer={(targetUid) =>
            runAction(() =>
              activeService.kickPlayer(room.roomCode, session.uid, targetUid),
            )
          }
          onUpdateSettings={(settings: GameSettings) =>
            runAction(() =>
              activeService.updateSettings(room.roomCode, session.uid, settings),
            )
          }
          onAddBot={() =>
            runAction(() => activeService.addBot(room.roomCode, session.uid))
          }
          onCastToTv={
            session.mode === "firebase" && castState.sdkAvailable
              ? () => handleCastRoom(room.roomCode)
              : undefined
          }
          onStopCast={stopCasting}
          castState={castState}
          onOpenRules={() => setRulesOpen(true)}
          busy={busy}
        />
      ) : room.status === "finished" ? (
        /* PHONE CONTROLLER: MATCH COMPLETE */
        <WinnerScreen
          room={room}
          uid={session.uid}
          onPlayAgain={() =>
            runAction(() => activeService.playAgain(room.roomCode, session.uid))
          }
          onLeaveRoom={handleLeaveRoom}
          busy={busy}
        />
      ) : (
        /* PHONE CONTROLLER: ACTIVE GAMEPLAY */
        <GameTable
          room={room}
          myHand={myPrivateHand}
          uid={session.uid}
          onRollMyCup={() =>
            runAction(async () => {
              await activeService.rollMyCup(room.roomCode, session.uid);
            })
          }
          onPlaceBid={(quantity: number, face: DieFace) =>
            runAction(() =>
              activeService.placeBid(room.roomCode, session.uid, quantity, face),
            )
          }
          onChallenge={(type: ChallengeType) =>
            runAction(() =>
              activeService.callChallenge(room.roomCode, session.uid, type),
            )
          }
          onAdvanceAfterReveal={() =>
            runAction(() =>
              activeService.advanceAfterReveal(room.roomCode, session.uid),
            )
          }
          onSkipAfkTurn={() =>
            runAction(() => activeService.skipAfkTurn(room.roomCode, session.uid))
          }
          onKickPlayer={(targetUid) =>
            runAction(() =>
              activeService.kickPlayer(room.roomCode, session.uid, targetUid),
            )
          }
          onLeaveRoom={handleLeaveRoom}
          onOpenRules={() => setRulesOpen(true)}
          busy={busy}
        />
      )}

      <RulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        settings={room?.settings ?? DEFAULT_SETTINGS}
      />
    </div>
  );
}

export default App;
