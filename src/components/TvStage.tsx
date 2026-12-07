import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Crown,
  Dices,
  FastForward,
  HelpCircle,
  LogOut,
  Monitor,
  Play,
  RotateCcw,
  Skull,
  Sparkles,
  Trophy,
  UserX,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  FACE_NAMES,
  FACE_SINGULAR,
  buildOutcomeStagePrompt,
  formatBidText,
  getActiveUids,
  getPlayerInitials,
  getTotalDiceInPlay,
  isDieMatchingBid,
  pickAvatarColor,
  resolveChallenge,
} from "../game/rules";
import { useWakeLock } from "../hooks/useWakeLock";
import { soundFx } from "../services/soundEffects";
import type { GameSettings, Room } from "../types/game";
import { DieSvg, HiddenDicePips } from "./DieSvg";
import { StageBanner } from "./StageBanner";

interface TvStageProps {
  room: Room;
  mode: "firebase" | "demo";
  canControl: boolean;
  onStartGame: () => Promise<void>;
  onUpdateSettings: (settings: GameSettings) => Promise<void>;
  onAddBot?: () => Promise<void>;
  onKickPlayer: (targetUid: string) => Promise<void>;
  onSkipAfkTurn: () => Promise<void>;
  onAdvanceAfterReveal: () => Promise<void>;
  onPlayAgain: () => Promise<void>;
  onExitTv: () => Promise<void>;
  onOpenRules: () => void;
  busy: boolean;
}

export function TvStage({
  room,
  mode,
  canControl,
  onStartGame,
  onUpdateSettings,
  onAddBot,
  onKickPlayer,
  onSkipAfkTurn,
  onAdvanceAfterReveal,
  onPlayAgain,
  onExitTv,
  onOpenRules,
  busy,
}: TvStageProps) {
  const wakeLockActive = useWakeLock(true);
  const [muted, setMuted] = useState(soundFx.isMuted());
  const [revealedCount, setRevealedCount] = useState(0);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFx.setMuted(next);
  };

  const players = useMemo(
    () =>
      room.turnOrder
        .map((id) => room.players[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [room.turnOrder, room.players],
  );

  const activeUids = useMemo(() => getActiveUids(room), [room]);
  const totalDice = useMemo(() => getTotalDiceInPlay(room.players), [room.players]);

  const joinUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/liars-dice?room=${room.roomCode}`
      : `https://play.pumproom.democrat/liars-dice?room=${room.roomCode}`;

  const shortHost =
    typeof window !== "undefined" ? window.location.host : "play.pumproom.democrat";

  // Revealed hands are strictly read from public room.revealedHands ONLY during reveal phase
  const revealedHands = room.roundPhase === "reveal" ? room.revealedHands ?? {} : {};
  const allHandsRevealedInDb =
    room.roundPhase === "reveal" &&
    activeUids.length > 0 &&
    activeUids.every(
      (id) => revealedHands[id] && revealedHands[id].roundNumber === room.roundNumber,
    );

  const outcome = useMemo(
    () =>
      allHandsRevealedInDb ? resolveChallenge(room, revealedHands) : null,
    [allHandsRevealedInDb, room, revealedHands],
  );

  // Dramatic one-by-one cup reveal sequencer on TV
  useEffect(() => {
    if (room.roundPhase !== "reveal" || !room.challenge) {
      setRevealedCount(0);
      return;
    }

    if (!allHandsRevealedInDb) {
      setRevealedCount(0);
      return;
    }

    setRevealedCount(0);
    let step = 0;
    const timers: number[] = [];

    activeUids.forEach((uid, idx) => {
      const timer = window.setTimeout(() => {
        step = idx + 1;
        setRevealedCount(step);
        const hand = revealedHands[uid];
        const hasMatch = Boolean(
          hand?.dice.some(
            (die) =>
              isDieMatchingBid(
                die,
                room.challenge!.bid.face,
                room.settings.wildOnes,
              ) !== "none",
          ),
        );
        soundFx.playCupFlip(hasMatch);

        // Final cup verdict sound
        if (step === activeUids.length && outcome) {
          const verdictTimer = window.setTimeout(() => {
            if (outcome.type === "spot_on" && outcome.challengerWon) {
              soundFx.playVictoryFanfare();
            } else {
              soundFx.playBustBuzz();
            }
          }, 420);
          timers.push(verdictTimer);
        }
      }, 650 + idx * 820);
      timers.push(timer);
    });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [
    room.roundPhase,
    room.roundNumber,
    room.challenge?.createdAt,
    allHandsRevealedInDb,
  ]);

  // Trigger subtle SFX on room transitions
  const prevStateRef = useRef({
    playerCount: players.length,
    status: room.status,
    roundPhase: room.roundPhase,
    bidTs: room.currentBid?.timestamp ?? 0,
    rolledCount: 0,
  });

  useEffect(() => {
    const prev = prevStateRef.current;
    const rolledCount = activeUids.filter(
      (id) => room.players[id]?.rolledRound === room.roundNumber,
    ).length;

    if (room.status === "lobby" && players.length > prev.playerCount) {
      soundFx.playPlayerJoin();
    }
    if (
      room.status === "playing" &&
      room.roundPhase === "rolling" &&
      (prev.roundPhase !== "rolling" || rolledCount > prev.rolledCount)
    ) {
      soundFx.playDiceShake();
    }
    if (
      room.roundPhase === "bidding" &&
      room.currentBid &&
      room.currentBid.timestamp !== prev.bidTs
    ) {
      soundFx.playBidLock();
    }
    if (room.roundPhase === "reveal" && prev.roundPhase !== "reveal") {
      soundFx.playLiarCall();
    }
    if (room.status === "finished" && prev.status !== "finished") {
      soundFx.playVictoryFanfare();
    }

    prevStateRef.current = {
      playerCount: players.length,
      status: room.status,
      roundPhase: room.roundPhase,
      bidTs: room.currentBid?.timestamp ?? 0,
      rolledCount,
    };
  }, [
    players.length,
    room.status,
    room.roundPhase,
    room.roundNumber,
    room.currentBid?.timestamp,
    activeUids,
    room.players,
  ]);

  const revealFinished =
    room.roundPhase === "reveal" &&
    allHandsRevealedInDb &&
    revealedCount >= activeUids.length &&
    outcome !== null;

  // Live tally across cups revealed so far
  const liveTally = useMemo(() => {
    if (room.roundPhase !== "reveal" || !room.challenge) {
      return { total: 0, wilds: 0 };
    }
    let total = 0;
    let wilds = 0;
    const visibleUids = activeUids.slice(0, revealedCount);
    for (const id of visibleUids) {
      const hand = revealedHands[id];
      if (!hand) continue;
      for (const die of hand.dice) {
        const match = isDieMatchingBid(
          die,
          room.challenge.bid.face,
          room.settings.wildOnes,
        );
        if (match === "exact") total += 1;
        if (match === "wild") {
          total += 1;
          wilds += 1;
        }
      }
    }
    return { total, wilds };
  }, [room.roundPhase, room.challenge, activeUids, revealedCount, revealedHands, room.settings.wildOnes]);

  // Stage Director Banner prompt (switches to verdict once final cup flips!)
  const activeStagePrompt =
    revealFinished && outcome
      ? buildOutcomeStagePrompt(room, outcome)
      : room.stagePrompt;

  const willEndMatch =
    outcome !== null &&
    activeUids.filter((id) => {
      const p = room.players[id];
      if (!p) return false;
      const lost = outcome.loserUids.includes(id) ? 1 : 0;
      const gained = outcome.gainerUid === id ? 1 : 0;
      return p.diceCount - lost + gained > 0;
    }).length <= 1;

  const rolledCount = activeUids.filter(
    (id) => room.players[id]?.rolledRound === room.roundNumber,
  ).length;

  const winner = room.winnerUid ? room.players[room.winnerUid] : null;
  const standings = [...players].sort(
    (a, b) => b.score - a.score || b.diceCount - a.diceCount,
  );

  return (
    <div className="relative z-10 h-[100dvh] w-full overflow-hidden flex flex-col px-6 lg:px-10 py-4 select-none">
      {/* Persistent TV Stage Top Bar */}
      <header className="flex items-center justify-between gap-4 shrink-0 mb-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-400 shadow-glow">
            <Monitor className="w-5 h-5" />
          </span>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber-400">
              {shortHost} · TV STAGE
            </p>
            <h1 className="font-display text-lg font-bold leading-none text-white">
              Liar&apos;s Dice
            </h1>
          </div>

          <div className="ml-2 inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-1.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-amber-300/80">
              ROOM
            </span>
            <span className="font-mono text-lg font-bold tracking-[0.22em] text-amber-300">
              {room.roomCode}
            </span>
          </div>

          {room.status === "playing" && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-studio-card px-3.5 py-1.5 font-mono text-sm text-slate-200">
              <span>Round {room.roundNumber}</span>
              <span className="text-slate-600">·</span>
              <span className="text-amber-300 font-bold">{totalDice} dice in play</span>
              {room.settings.wildOnes && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-sky-300">★ 1s Wild</span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {wakeLockActive && (
            <span className="hidden xl:inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 font-mono text-[11px] text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              SCREEN AWAKE
            </span>
          )}
          {mode === "demo" && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 font-mono text-[11px] text-sky-300">
              <Sparkles className="w-3.5 h-3.5" />
              DEMO SYNC
            </span>
          )}
          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-studio-card px-3 py-2 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white transition"
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-red-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-400" />
            )}
            <span className="hidden md:inline">{muted ? "Muted" : "SFX On"}</span>
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="rounded-xl border border-white/10 bg-studio-card p-2 text-slate-300 hover:border-white/25 hover:text-white transition"
            aria-label="Game rules"
          >
            <HelpCircle className="w-4 h-4 text-amber-400" />
          </button>
          <button
            type="button"
            onClick={onExitTv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-studio-card px-3 py-2 text-xs font-medium text-slate-300 hover:border-red-500/40 hover:text-red-300 transition"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden md:inline">Exit TV</span>
          </button>
        </div>
      </header>

      {/* ==================== LOBBY STAGE (16:9 ZERO SCROLL) ==================== */}
      {room.status === "lobby" && (
        <div className="flex-1 min-h-0 flex flex-col gap-4">
          <StageBanner prompt={activeStagePrompt} size="tv" />

          <div className="flex-1 min-h-0 grid grid-cols-12 gap-6">
            {/* Left Column: Giant Room Code + Scannable QR Code */}
            <section className="col-span-5 rounded-3xl border border-amber-500/30 bg-studio-card/95 p-6 shadow-studio flex flex-col items-center justify-between text-center">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.26em] text-slate-400">
                  JOIN ON YOUR PHONE AT
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-amber-400">
                  {shortHost}
                </p>
              </div>

              <div className="my-2 rounded-3xl bg-white p-4 shadow-[0_16px_48px_rgba(0,0,0,0.6)]">
                <QRCodeSVG
                  value={joinUrl}
                  size={210}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#080a0f"
                />
              </div>

              <div className="w-full rounded-2xl border border-white/10 bg-studio-elevated px-5 py-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-slate-400">
                  ROOM CODE
                </p>
                <p className="font-mono text-5xl xl:text-6xl font-bold tracking-[0.26em] text-white pl-[0.26em]">
                  {room.roomCode}
                </p>
              </div>
            </section>

            {/* Right Column: Live Joined Players + Settings + Start */}
            <section className="col-span-7 rounded-3xl border border-white/10 bg-studio-card/90 p-6 shadow-studio flex flex-col justify-between min-h-0">
              <div className="min-h-0 flex-1 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      Players at the Table ({players.length}/8)
                    </h2>
                    <p className="text-sm text-slate-400">
                      First phone to join gets the{" "}
                      <span className="text-amber-400 font-semibold">VIP Crown</span> to
                      start &amp; control the table.
                    </p>
                  </div>

                  {canControl && onAddBot && players.length < 8 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onAddBot}
                      className="inline-flex items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/15 px-4 py-2.5 font-mono text-xs font-semibold text-sky-200 hover:bg-sky-500/25 transition"
                    >
                      <Bot className="w-4 h-4" /> + Add Computer
                    </button>
                  )}
                </div>

                {/* Player Avatar Grid */}
                {players.length === 0 ? (
                  <div className="flex-1 rounded-2xl border border-dashed border-white/15 bg-studio-elevated/60 flex flex-col items-center justify-center text-center p-6">
                    <Dices className="w-12 h-12 text-amber-400/60 mb-3 animate-bounce" />
                    <p className="font-display text-2xl font-bold text-white">
                      Waiting for Players...
                    </p>
                    <p className="mt-1 text-sm text-slate-400 max-w-md">
                      Point your phone camera at the QR code on the left — or tap{" "}
                      <span className="text-sky-300 font-semibold">+ Add Computer</span> to
                      test solo!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 overflow-hidden">
                    {players.map((player, idx) => {
                      const color =
                        player.avatarColor ?? pickAvatarColor(player.uid, idx);
                      const isVip = player.uid === room.vipUid;
                      return (
                        <div
                          key={player.uid}
                          className={`relative rounded-2xl border p-3.5 flex flex-col items-center text-center animate-die-pop ${
                            isVip
                              ? "border-amber-400/50 bg-amber-500/10"
                              : "border-white/10 bg-studio-elevated"
                          }`}
                        >
                          {canControl && (
                            <button
                              type="button"
                              onClick={() => onKickPlayer(player.uid)}
                              className="absolute top-2 right-2 rounded-lg p-1 text-slate-500 hover:bg-red-500/15 hover:text-red-400 transition"
                              aria-label={`Remove ${player.name}`}
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <div
                            className="h-14 w-14 rounded-2xl flex items-center justify-center font-display text-xl font-bold text-slate-950 shadow-lg mb-2"
                            style={{ backgroundColor: color }}
                          >
                            {player.isBot ? (
                              <Bot className="w-7 h-7 text-slate-950" />
                            ) : (
                              getPlayerInitials(player.name)
                            )}
                          </div>

                          <p className="font-display text-base font-bold text-white truncate max-w-full">
                            {player.name}
                          </p>
                          <div className="mt-1 flex items-center gap-1">
                            {isVip && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                                <Crown className="w-3 h-3" /> VIP
                              </span>
                            )}
                            {player.isBot && (
                              <span className="rounded-full bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                                COMPUTER
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom Settings + Start Button Bar */}
              <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {([3, 5, 6] as const).map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={!canControl || busy}
                      onClick={() =>
                        onUpdateSettings({ ...room.settings, startingDice: count })
                      }
                      className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold transition ${
                        room.settings.startingDice === count
                          ? "border-amber-400 bg-amber-500/20 text-amber-300"
                          : "border-white/10 bg-studio-elevated text-slate-400 hover:text-white"
                      }`}
                    >
                      {count} Dice
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={!canControl || busy}
                    onClick={() =>
                      onUpdateSettings({
                        ...room.settings,
                        wildOnes: !room.settings.wildOnes,
                      })
                    }
                    className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold transition ${
                      room.settings.wildOnes
                        ? "border-amber-400 bg-amber-500/20 text-amber-300"
                        : "border-white/10 bg-studio-elevated text-slate-400"
                    }`}
                  >
                    Wild 1s: {room.settings.wildOnes ? "ON" : "OFF"}
                  </button>

                  <button
                    type="button"
                    disabled={!canControl || busy}
                    onClick={() =>
                      onUpdateSettings({
                        ...room.settings,
                        allowSpotOn: !room.settings.allowSpotOn,
                      })
                    }
                    className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold transition ${
                      room.settings.allowSpotOn
                        ? "border-sky-400 bg-sky-500/20 text-sky-300"
                        : "border-white/10 bg-studio-elevated text-slate-400"
                    }`}
                  >
                    Spot On: {room.settings.allowSpotOn ? "ON" : "OFF"}
                  </button>
                </div>

                {canControl && (
                  <button
                    type="button"
                    disabled={players.length < 2 || busy}
                    onClick={onStartGame}
                    className="inline-flex items-center gap-2.5 rounded-2xl bg-amber-500 px-7 py-3.5 font-display text-lg font-bold text-slate-950 shadow-glow hover:bg-amber-400 disabled:opacity-35 disabled:shadow-none active:scale-[0.98] transition"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    {players.length < 2 ? "Need 2+ Players" : "Start Game"}
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================== ACTIVE GAMEPLAY STAGE (16:9 ZERO SCROLL) ==================== */}
      {room.status === "playing" && (
        <div className="flex-1 min-h-0 flex flex-col gap-4">
          {/* Top Stage Director Banner */}
          <StageBanner prompt={activeStagePrompt} size="tv" />

          {/* Center Public Arena */}
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-4">
            {/* Phase-specific Stage Centerpiece */}
            {room.roundPhase === "rolling" ? (
              <section className="flex-1 rounded-3xl border border-amber-500/30 bg-studio-card/90 p-6 flex flex-col items-center justify-center text-center shadow-studio">
                <div className="inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-500/20 border border-amber-400/40 text-amber-400 shadow-glow mb-4">
                  <Dices className="w-10 h-10 animate-dice-shake" />
                </div>
                <p className="font-display text-4xl font-bold text-white">
                  {rolledCount} / {activeUids.length} Cups Locked In
                </p>
                <p className="mt-2 text-lg text-slate-300">
                  Tap <span className="text-amber-400 font-bold">Shake &amp; Roll</span>{" "}
                  on your phone — keep your dice hidden from the room!
                </p>
              </section>
            ) : room.roundPhase === "bidding" ? (
              <section className="flex-1 min-h-0 rounded-3xl border border-white/10 bg-studio-card/90 px-8 py-5 shadow-studio flex flex-col justify-between">
                <div className="flex-1 flex items-center justify-center">
                  {room.currentBid ? (
                    <div className="flex items-center gap-8 lg:gap-12">
                      <div className="text-right">
                        <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-400">
                          CURRENT BID TO BEAT
                        </p>
                        <p className="mt-1 font-display text-6xl lg:text-7xl font-bold text-white leading-none">
                          <span className="font-mono text-amber-400">
                            {room.currentBid.quantity}×
                          </span>{" "}
                          {room.currentBid.quantity === 1
                            ? FACE_SINGULAR[room.currentBid.face]
                            : FACE_NAMES[room.currentBid.face]}
                        </p>
                        <p className="mt-2 text-lg text-slate-300">
                          Bid by{" "}
                          <span className="font-bold text-white">
                            {room.players[room.currentBid.bidderUid]?.name ?? "Player"}
                          </span>
                        </p>
                      </div>

                      <div className="scale-125 lg:scale-150 origin-center p-4">
                        <DieSvg
                          value={room.currentBid.face}
                          size="lg"
                          wildOneAccent={
                            room.settings.wildOnes && room.currentBid.face === 1
                          }
                          animatePop
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="text-center">
                      <p className="font-mono text-xs uppercase tracking-[0.25em] text-amber-400">
                        ROUND {room.roundNumber} OPENING CALL
                      </p>
                      <p className="mt-2 font-display text-4xl lg:text-5xl font-bold text-white">
                        Waiting for{" "}
                        <span className="text-amber-400">
                          {room.currentTurnUid
                            ? room.players[room.currentTurnUid]?.name
                            : "first player"}
                        </span>{" "}
                        to open the bidding...
                      </p>
                    </div>
                  )}
                </div>

                {/* Bid History Strip + TV Skip AFK Button */}
                <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="font-mono text-xs uppercase tracking-widest text-slate-500 shrink-0">
                      BID TRAIL:
                    </span>
                    {room.bidHistory.length === 0 ? (
                      <span className="font-mono text-xs text-slate-500">
                        No bids yet this round
                      </span>
                    ) : (
                      <div className="flex items-center gap-2 overflow-hidden">
                        {room.bidHistory.slice(-6).map((b, idx, arr) => {
                          const isLatest = idx === arr.length - 1;
                          return (
                            <span
                              key={`${b.timestamp}-${idx}`}
                              className={`shrink-0 rounded-xl border px-3 py-1 font-mono text-xs font-semibold ${
                                isLatest
                                  ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                                  : "border-white/10 bg-studio-elevated text-slate-400"
                              }`}
                            >
                              {room.players[b.bidderUid]?.name?.split(" ")[0]}:{" "}
                              {formatBidText(b)}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {canControl && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onSkipAfkTurn}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-studio-elevated px-3 py-1.5 font-mono text-xs text-slate-300 hover:border-amber-400/40 hover:text-amber-300 transition"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      Skip AFK Turn
                    </button>
                  )}
                </div>
              </section>
            ) : (
              /* DRAMATIC REVEAL STAGE: One-by-one cup flips + live tally */
              <section className="flex-1 min-h-0 rounded-3xl border border-red-500/35 bg-studio-card/95 p-5 shadow-studio flex flex-col justify-between gap-3">
                {/* Live Tally Bar */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-studio-elevated px-5 py-3">
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-xs uppercase tracking-widest text-slate-400">
                      BID ON TRIAL:
                    </span>
                    <span className="font-display text-2xl font-bold text-amber-300">
                      {room.challenge ? formatBidText(room.challenge.bid) : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-xs uppercase tracking-widest text-slate-400">
                        MATCHES REVEALED:
                      </span>
                      <span className="font-mono text-3xl font-bold text-white">
                        {liveTally.total}
                      </span>
                      {room.challenge && (
                        <span className="font-mono text-sm text-slate-400">
                          / {room.challenge.bid.quantity} needed
                        </span>
                      )}
                    </div>
                    {liveTally.wilds > 0 && (
                      <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-1 font-mono text-xs font-bold text-sky-300">
                        incl. {liveTally.wilds} wild 1{liveTally.wilds > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>

                  {revealFinished && canControl && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onAdvanceAfterReveal}
                      className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 font-display text-base font-bold text-slate-950 shadow-glow hover:bg-amber-400 transition"
                    >
                      {willEndMatch ? "Crown Winner" : "Next Round"}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* One-by-one Revealed Cups Grid */}
                <div className="flex-1 min-h-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {activeUids.map((playerUid, idx) => {
                    const player = room.players[playerUid];
                    const hand = revealedHands[playerUid];
                    const isFlipped = idx < revealedCount && Boolean(hand);
                    const isLoser =
                      revealFinished && outcome?.loserUids.includes(playerUid);
                    const isGainer =
                      revealFinished && outcome?.gainerUid === playerUid;
                    const color =
                      player?.avatarColor ?? pickAvatarColor(playerUid, idx);

                    return (
                      <div
                        key={playerUid}
                        className={`rounded-2xl border-2 p-4 flex flex-col justify-between transition-all duration-300 ${
                          isLoser
                            ? "border-red-500 bg-red-500/15 shadow-danger"
                            : isGainer
                              ? "border-sky-400 bg-sky-500/15"
                              : isFlipped
                                ? "border-amber-400/45 bg-studio-elevated"
                                : "border-white/10 bg-studio-elevated/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-8 w-8 rounded-lg shrink-0 flex items-center justify-center font-display text-xs font-bold text-slate-950"
                              style={{ backgroundColor: color }}
                            >
                              {getPlayerInitials(player?.name ?? "?")}
                            </span>
                            <span className="font-display text-base font-bold text-white truncate">
                              {player?.name}
                            </span>
                          </div>

                          {isLoser && (
                            <span className="rounded-lg bg-red-500/25 px-2 py-0.5 font-mono text-xs font-bold text-red-300">
                              -1 DIE
                            </span>
                          )}
                          {isGainer && (
                            <span className="rounded-lg bg-sky-500/25 px-2 py-0.5 font-mono text-xs font-bold text-sky-200">
                              +1 DIE
                            </span>
                          )}
                        </div>

                        <div className="my-auto py-3 flex flex-wrap items-center justify-center gap-2">
                          {isFlipped && hand && room.challenge ? (
                            hand.dice.map((die, dieIdx) => {
                              const match = isDieMatchingBid(
                                die,
                                room.challenge!.bid.face,
                                room.settings.wildOnes,
                              );
                              return (
                                <DieSvg
                                  key={`${playerUid}-${dieIdx}`}
                                  value={die}
                                  size="md"
                                  highlight={
                                    match === "exact"
                                      ? "exact"
                                      : match === "wild"
                                        ? "wild"
                                        : "dim"
                                  }
                                  animatePop
                                  delayMs={dieIdx * 65}
                                />
                              );
                            })
                          ) : (
                            <div className="flex flex-col items-center gap-2 py-2">
                              <HiddenDicePips
                                count={player?.diceCount ?? 0}
                                max={room.settings.startingDice}
                              />
                              <span className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
                                {allHandsRevealedInDb ? "Lifting cup..." : "Collecting cup..."}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Public Seated Players Strip (Strictly facedown dice counts — NEVER private values!) */}
            {room.roundPhase !== "reveal" && (
              <section
                aria-label="Players around the table"
                className="shrink-0 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8 gap-2.5"
              >
                {players.map((player, idx) => {
                  const eliminated = player.diceCount <= 0;
                  const isTurn =
                    room.roundPhase === "bidding" &&
                    room.currentTurnUid === player.uid &&
                    !eliminated;
                  const rolled = player.rolledRound === room.roundNumber;
                  const isVip = player.uid === room.vipUid;
                  const color =
                    player.avatarColor ?? pickAvatarColor(player.uid, idx);

                  return (
                    <div
                      key={player.uid}
                      className={`rounded-2xl border-2 px-3.5 py-2.5 transition-all ${
                        isTurn
                          ? "border-amber-400 bg-amber-500/15 animate-pulse-ring scale-[1.02]"
                          : eliminated
                            ? "border-white/5 bg-studio-elevated/40 opacity-40"
                            : "border-white/10 bg-studio-card/90"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span
                          className="h-8 w-8 rounded-lg shrink-0 flex items-center justify-center font-display text-xs font-bold text-slate-950"
                          style={{ backgroundColor: color }}
                        >
                          {player.isBot ? (
                            <Bot className="w-4 h-4 text-slate-950" />
                          ) : (
                            getPlayerInitials(player.name)
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <p className="font-display text-sm font-bold text-white truncate">
                              {player.name}
                            </p>
                            {isVip && (
                              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                          </div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                            {eliminated
                              ? "ELIMINATED"
                              : isTurn
                                ? "ACTIVE TURN"
                                : room.roundPhase === "rolling"
                                  ? rolled
                                    ? "CUP LOCKED"
                                    : "SHAKING..."
                                  : `${player.diceCount} ${player.diceCount === 1 ? "DIE" : "DICE"}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        {eliminated ? (
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                            <Skull className="w-3.5 h-3.5" /> Out
                          </span>
                        ) : (
                          <HiddenDicePips
                            count={player.diceCount}
                            max={room.settings.startingDice}
                          />
                        )}

                        {room.roundPhase === "rolling" && !eliminated && rolled && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        </div>
      )}

      {/* ==================== WINNER PODIUM STAGE ==================== */}
      {room.status === "finished" && (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-6">
          <StageBanner prompt={activeStagePrompt} size="tv" />

          <div className="flex-1 min-h-0 grid grid-cols-12 gap-6 items-center">
            <div className="col-span-7 rounded-3xl border border-amber-400/45 bg-studio-card p-8 text-center shadow-studio flex flex-col items-center justify-center">
              <div className="h-24 w-24 rounded-3xl bg-amber-500/20 border-2 border-amber-400/50 text-amber-400 flex items-center justify-center shadow-glow mb-4">
                <Trophy className="w-12 h-12" />
              </div>
              <p className="font-mono text-sm uppercase tracking-[0.28em] text-amber-400">
                LAST CUP STANDING
              </p>
              <h2 className="mt-2 font-display text-5xl lg:text-6xl font-bold text-white">
                {winner?.name ?? "Champion"}
              </h2>
              <p className="mt-2 text-lg text-slate-400">
                Table Champion · Room {room.roomCode}
              </p>

              {canControl && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onPlayAgain}
                  className="mt-7 inline-flex items-center gap-2.5 rounded-2xl bg-amber-500 px-8 py-4 font-display text-xl font-bold text-slate-950 shadow-glow hover:bg-amber-400 transition"
                >
                  <RotateCcw className="w-5 h-5" />
                  Play Again
                </button>
              )}
            </div>

            <div className="col-span-5 rounded-3xl border border-white/10 bg-studio-card p-6 shadow-studio">
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-slate-400 mb-4">
                MATCH STANDINGS
              </p>
              <ul className="space-y-2.5">
                {standings.map((p, idx) => (
                  <li
                    key={p.uid}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                      p.uid === room.winnerUid
                        ? "border-amber-400/45 bg-amber-500/15"
                        : "border-white/5 bg-studio-elevated"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-slate-400 w-5">
                        #{idx + 1}
                      </span>
                      <span className="font-display text-lg font-bold text-white">
                        {p.name}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold text-amber-300">
                      {p.score} {p.score === 1 ? "win" : "wins"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
