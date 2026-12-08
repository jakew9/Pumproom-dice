import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Anchor,
  ArrowRight,
  Bot,
  Cast,
  CheckCircle2,
  Crown,
  Dices,
  FastForward,
  HelpCircle,
  LogOut,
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
import type { CastSenderSnapshot } from "../services/cast";
import { soundFx } from "../services/soundEffects";
import { formatRevealVerdict, pirateSubtext } from "../theme/pirateVoice";
import type { GameSettings, Room } from "../types/game";
import { DieSvg, HiddenDicePips } from "./DieSvg";
import {
  ChallengeOverlay,
  RoomMedallion,
  ScreenShake,
  VerdictOverlay,
  useChallengeFlash,
  useRoundStartRattle,
  useTimedFlag,
} from "./PirateUi";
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
  onCastToTv?: () => Promise<void>;
  onStopCast?: () => void;
  castState?: CastSenderSnapshot;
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
  onCastToTv,
  onStopCast,
  castState,
  onExitTv,
  onOpenRules,
  busy,
}: TvStageProps) {
  const wakeLockActive = useWakeLock(true);
  const [muted, setMuted] = useState(soundFx.isMuted());
  const [revealedCount, setRevealedCount] = useState(0);

  const challengeFlash = useChallengeFlash(room);
  const cupRattling = useRoundStartRattle(room.roundPhase, room.roundNumber);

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

  const verdictOverlayVisible = useTimedFlag(
    revealFinished && room.challenge
      ? `${room.roundNumber}:${room.challenge.createdAt}`
      : null,
    2500,
  );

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

  // Stage Director Banner prompt switches IMMEDIATELY as soon as hands resolve,
  // announcing right away who loses a die while the cups lift below.
  const activeStagePrompt =
    room.roundPhase === "reveal" && outcome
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
    <>
      <ChallengeOverlay flash={challengeFlash} size="tv" />

      {outcome && (
        <VerdictOverlay
          visible={verdictOverlayVisible}
          tone={outcome.type === "spot_on" && outcome.challengerWon ? "spectral" : "danger"}
          headline={formatRevealVerdict(room, outcome)}
          detail={pirateSubtext(outcome.detail)}
        />
      )}

      <ScreenShake
        active={Boolean(challengeFlash)}
        className="relative z-10 h-[100dvh] w-full overflow-hidden flex flex-col px-6 lg:px-10 py-4 select-none"
      >
        {/* Persistent Captain's Cabin TV Stage Top Bar */}
        <header className="flex items-center justify-between gap-4 shrink-0 mb-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-400/45 text-amber-400 shadow-glow">
              <Anchor className="w-5 h-5" />
            </span>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber-400">
                {shortHost} · CAPTAIN&apos;S CABIN
              </p>
              <h1 className="font-pirate text-2xl leading-none gold-leaf">
                Liar&apos;s Dice
              </h1>
            </div>

            <div className="ml-2 inline-flex items-center gap-2">
              <RoomMedallion code={room.roomCode} size="sm" />
            </div>

            {room.status === "playing" && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#2a3833] bg-studio-card/90 px-3.5 py-1.5 font-mono text-sm text-parchment">
                <span>Round {room.roundNumber}</span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-300 font-bold">{totalDice} bones in play</span>
                {room.settings.wildOnes && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="text-sky-300">★ 1s Cursed</span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {wakeLockActive && (
              <span className="hidden xl:inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/10 px-3 py-2 font-mono text-[11px] text-sky-300">
                <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(45,212,191,0.85)]" />
                LANTERN LIT
              </span>
            )}
            {mode === "demo" && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 font-mono text-[11px] text-sky-300">
                <Sparkles className="w-3.5 h-3.5" />
                GHOST SYNC
              </span>
            )}
            {onCastToTv && (
              castState?.isConnected && castState.castRoomCode === room.roomCode ? (
                <button
                  type="button"
                  onClick={onStopCast}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/20 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/30 transition"
                  title="Stop casting to Chromecast"
                >
                  <Cast className="w-4 h-4 text-sky-300" />
                  <span className="hidden md:inline">
                    Castin&apos; · {castState.deviceName ?? "TV"} (Stop)
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || castState?.isConnecting}
                  onClick={() => void onCastToTv()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-50 transition"
                  title="Cast this table to a Chromecast TV"
                >
                  <Cast className="w-4 h-4 text-sky-300" />
                  <span className="hidden md:inline">
                    {castState?.isConnecting ? "Castin'..." : "Cast to TV"}
                  </span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={toggleMute}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2a3833] bg-studio-card/90 px-3 py-2 text-xs font-medium text-parchment hover:border-amber-400/40 transition"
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
              className="rounded-xl border border-[#2a3833] bg-studio-card/90 p-2 text-parchment hover:border-amber-400/40 transition"
              aria-label="Game rules"
            >
              <HelpCircle className="w-4 h-4 text-amber-400" />
            </button>
            <button
              type="button"
              onClick={onExitTv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2a3833] bg-studio-card/90 px-3 py-2 text-xs font-medium text-slate-300 hover:border-red-500/45 hover:text-red-300 transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Leave Cabin</span>
            </button>
          </div>
        </header>

        {/* ==================== LOBBY STAGE (16:9 ZERO SCROLL) ==================== */}
        {room.status === "lobby" && (
          <div className="flex-1 min-h-0 flex flex-col gap-4">
            <StageBanner prompt={activeStagePrompt} size="tv" />

            <div className="flex-1 min-h-0 grid grid-cols-12 gap-6">
              {/* Left Column: Aztec Seal Medallion + Parchment Treasure Chart QR */}
              <section className="driftwood-card !border-amber-500/35 col-span-5 rounded-3xl p-5 flex flex-col items-center justify-between text-center">
                <div>
                  <p className="font-mono text-xs uppercase tracking-[0.26em] text-slate-400">
                    BOARD ON YER PHONE AT
                  </p>
                  <p className="mt-1 font-display text-xl lg:text-2xl font-bold gold-leaf">
                    {shortHost}
                  </p>
                </div>

                <div className="parchment my-2 rounded-3xl p-3.5">
                  <div className="rounded-2xl bg-white p-2.5 shadow-inner">
                    <QRCodeSVG
                      value={joinUrl}
                      size={180}
                      level="M"
                      bgColor="#ffffff"
                      fgColor="#1f1408"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-left">
                    <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-slate-400">
                      AZTEC SHIP SEAL
                    </p>
                    <p className="font-pirate text-3xl gold-leaf">
                      {room.roomCode}
                    </p>
                  </div>
                  <RoomMedallion code={room.roomCode} size="lg" />
                </div>
              </section>

              {/* Right Column: Live Joined Crew + Settings + Start */}
              <section className="driftwood-card col-span-7 rounded-3xl p-6 flex flex-col justify-between min-h-0">
                <div className="min-h-0 flex-1 flex flex-col">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="font-pirate text-3xl gold-leaf">
                        Crew at the Table ({players.length}/8)
                      </h2>
                      <p className="text-sm text-slate-300">
                        First sailor to board takes the{" "}
                        <span className="text-amber-400 font-semibold">Captain&apos;s Crown</span> to
                        weigh anchor.
                      </p>
                    </div>

                    {canControl && onAddBot && players.length < 8 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onAddBot}
                        className="inline-flex items-center gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 px-4 py-2.5 font-mono text-xs font-semibold text-sky-200 hover:bg-sky-500/25 transition"
                      >
                        <Bot className="w-4 h-4" /> + Add Computer
                      </button>
                    )}
                  </div>

                  {/* Crew Avatar Grid */}
                  {players.length === 0 ? (
                    <div className="flex-1 rounded-2xl border border-dashed border-[#2b3a35] bg-black/25 flex flex-col items-center justify-center text-center p-6">
                      <Dices className="w-12 h-12 text-amber-400/70 mb-3 animate-bounce" />
                      <p className="font-pirate text-3xl gold-leaf">
                        Awaitin&apos; the Crew...
                      </p>
                      <p className="mt-1 text-sm text-slate-300 max-w-md">
                        Aim yer spyglass at the chart on the left — or tap{" "}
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
                            className={`nameplate relative rounded-2xl p-3.5 flex flex-col items-center text-center animate-die-pop ${
                              isVip ? "!border-amber-400/60 shadow-[0_0_20px_rgba(217,119,6,0.22)]" : ""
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
                              className="h-14 w-14 rounded-2xl border border-black/40 flex items-center justify-center font-display text-xl font-bold text-slate-950 shadow-lg mb-2"
                              style={{ backgroundColor: color }}
                            >
                              {player.isBot ? (
                                <Bot className="w-7 h-7 text-slate-950" />
                              ) : (
                                getPlayerInitials(player.name)
                              )}
                            </div>

                            <p className="font-display text-base font-bold text-parchment truncate max-w-full">
                              {player.name}
                            </p>
                            <div className="mt-1 flex items-center gap-1">
                              {isVip && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/45 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                                  <Crown className="w-3 h-3" /> CAPTAIN
                                </span>
                              )}
                              {player.isBot && (
                                <span className="rounded-full bg-sky-500/20 border border-sky-400/35 px-2 py-0.5 font-mono text-[10px] text-sky-300">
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
                            : "border-[#2a3833] bg-studio-elevated text-slate-400 hover:text-parchment"
                        }`}
                      >
                        {count} Bones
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
                          ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                          : "border-[#2a3833] bg-studio-elevated text-slate-400"
                      }`}
                    >
                      Cursed 1s: {room.settings.wildOnes ? "ON" : "OFF"}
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
                          ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                          : "border-[#2a3833] bg-studio-elevated text-slate-400"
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
                      className="gold-button inline-flex items-center gap-2.5 rounded-2xl px-7 py-3.5 font-display text-lg font-bold disabled:opacity-35 disabled:shadow-none active:scale-[0.98] transition"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      {players.length < 2 ? "Need 2+ Sailors" : "Hoist Anchor"}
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
                <section className="leather-cup flex-1 rounded-3xl p-6 flex flex-col items-center justify-center text-center">
                  <div
                    className={`inline-flex h-24 w-24 items-center justify-center rounded-3xl bg-black/40 border border-amber-400/45 text-amber-400 shadow-glow mb-4 ${
                      cupRattling ? "animate-cup-rattle" : ""
                    }`}
                  >
                    <Dices className="w-12 h-12 animate-dice-shake" />
                  </div>
                  <p className="font-pirate text-5xl gold-leaf">
                    {rolledCount} / {activeUids.length} Cups Slammed Down
                  </p>
                  <p className="mt-2 text-lg text-parchment/85">
                    Tap <span className="text-amber-300 font-bold">Shake &amp; Roll</span>{" "}
                    on yer phone — guard yer bones from the crew!
                  </p>
                </section>
              ) : room.roundPhase === "bidding" ? (
                <section className="driftwood-card flex-1 min-h-0 rounded-3xl px-8 py-5 flex flex-col justify-between">
                  <div className="flex-1 flex items-center justify-center">
                    {room.currentBid ? (
                      <div className="parchment rounded-3xl px-10 py-6 flex items-center gap-8 lg:gap-12">
                        <div className="text-right">
                          <p className="font-mono text-xs font-bold uppercase tracking-[0.25em] ink-soft">
                            CAPTAIN&apos;S LOG · WAGER TO BEAT
                          </p>
                          <p className="mt-1 font-pirate text-6xl lg:text-7xl ink leading-none">
                            <span className="font-mono text-5xl lg:text-6xl font-bold text-[#8a4503]">
                              {room.currentBid.quantity}×
                            </span>{" "}
                            {room.currentBid.quantity === 1
                              ? FACE_SINGULAR[room.currentBid.face]
                              : FACE_NAMES[room.currentBid.face]}
                          </p>
                          <p className="mt-2 text-lg ink-soft">
                            Staked by{" "}
                            <span className="font-bold ink">
                              {room.players[room.currentBid.bidderUid]?.name ?? "Sailor"}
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
                      <div className="parchment rounded-3xl px-10 py-8 text-center">
                        <p className="font-mono text-xs font-bold uppercase tracking-[0.25em] ink-soft">
                          ROUND {room.roundNumber} OPENIN&apos; WAGER
                        </p>
                        <p className="mt-2 font-pirate text-4xl lg:text-5xl ink">
                          Awaitin&apos;{" "}
                          <span className="text-[#8a4503]">
                            {room.currentTurnUid
                              ? room.players[room.currentTurnUid]?.name
                              : "first sailor"}
                          </span>{" "}
                          to stake the first claim...
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Bid History Strip + TV Skip AFK Button */}
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <span className="font-mono text-xs uppercase tracking-widest text-slate-400 shrink-0">
                        WAGER TRAIL:
                      </span>
                      {room.bidHistory.length === 0 ? (
                        <span className="font-mono text-xs text-slate-500">
                          No wagers staked yet this round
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
                                    ? "border-amber-400/55 bg-amber-500/20 text-amber-200"
                                    : "border-[#2a3833] bg-studio-elevated text-slate-400"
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
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-[#2a3833] bg-studio-elevated px-3 py-1.5 font-mono text-xs text-slate-300 hover:border-amber-400/45 hover:text-amber-300 transition"
                      >
                        <FastForward className="w-3.5 h-3.5" />
                        Skip Idle Turn
                      </button>
                    )}
                  </div>
                </section>
              ) : (
                /* DRAMATIC REVEAL STAGE: One-by-one cup flips + live tally */
                <section className="driftwood-card !border-red-500/45 flex-1 min-h-0 rounded-3xl p-5 flex flex-col justify-between gap-3">
                  {/* Live Tally Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2b3a35] bg-black/35 px-5 py-3">
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-xs uppercase tracking-widest text-slate-400">
                        WAGER ON TRIAL:
                      </span>
                      <span className="font-pirate text-3xl gold-leaf">
                        {room.challenge ? formatBidText(room.challenge.bid) : ""}
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xs uppercase tracking-widest text-slate-400">
                          BONES REVEALED:
                        </span>
                        <span className="font-mono text-3xl font-bold text-parchment">
                          {liveTally.total}
                        </span>
                        {room.challenge && (
                          <span className="font-mono text-sm text-slate-400">
                            / {room.challenge.bid.quantity} needed
                          </span>
                        )}
                      </div>
                      {liveTally.wilds > 0 && (
                        <span className="rounded-full border border-sky-400/45 bg-sky-500/15 px-3 py-1 font-mono text-xs font-bold text-sky-300">
                          incl. {liveTally.wilds} cursed 1{liveTally.wilds > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>

                    {revealFinished && canControl && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onAdvanceAfterReveal}
                        className="gold-button inline-flex items-center gap-2 rounded-xl px-5 py-2.5 font-display text-base font-bold transition"
                      >
                        {willEndMatch ? "Claim Cursed Gold" : "Next Round"}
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
                              ? "border-red-500 bg-[#450a18]/75 shadow-danger"
                              : isGainer
                                ? "border-sky-400 bg-sky-500/15 shadow-spectral"
                                : isFlipped
                                  ? "border-amber-400/50 bg-studio-elevated"
                                  : "leather-cup opacity-90"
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
                              <span className="font-display text-base font-bold text-parchment truncate">
                                {player?.name}
                              </span>
                            </div>

                            {isLoser && (
                              <span className="rounded-lg bg-red-500/25 border border-red-400/40 px-2 py-0.5 font-mono text-xs font-bold text-red-200">
                                -1 BONE
                              </span>
                            )}
                            {isGainer && (
                              <span className="rounded-lg bg-sky-500/25 border border-sky-400/40 px-2 py-0.5 font-mono text-xs font-bold text-sky-200">
                                +1 BONE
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
                                  size="lg"
                                />
                                <span className="font-mono text-[11px] uppercase tracking-widest text-amber-100/60">
                                  {allHandsRevealedInDb ? "Liftin' cup..." : "Gatherin' cup..."}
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

              {/* Public Seated Crew Banners (Strictly facedown bone icons — NEVER private values!) */}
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
                        className={`nameplate rounded-2xl px-3.5 py-2.5 transition-all ${
                          isTurn
                            ? "nameplate-active animate-spectral-glow scale-[1.02]"
                            : eliminated
                              ? "opacity-40"
                              : ""
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <span
                            className="h-8 w-8 rounded-lg border border-black/40 shrink-0 flex items-center justify-center font-display text-xs font-bold text-slate-950"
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
                              <p className="font-display text-sm font-bold text-parchment truncate">
                                {player.name}
                              </p>
                              {isVip && (
                                <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              )}
                            </div>
                            <p
                              className={`font-mono text-[10px] uppercase tracking-wider ${
                                isTurn ? "spectral-text font-bold" : "text-slate-400"
                              }`}
                            >
                              {eliminated
                                ? "CLAIMED"
                                : isTurn
                                  ? "ACTIVE WAGER"
                                  : room.roundPhase === "rolling"
                                    ? rolled
                                      ? "CUP LOCKED"
                                      : "RATTLIN'..."
                                    : `${player.diceCount} ${player.diceCount === 1 ? "BONE" : "BONES"}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between">
                          {eliminated ? (
                            <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                              <Skull className="w-3.5 h-3.5" /> Adrift
                            </span>
                          ) : (
                            <HiddenDicePips
                              count={player.diceCount}
                              max={room.settings.startingDice}
                            />
                          )}

                          {room.roundPhase === "rolling" && !eliminated && rolled && (
                            <CheckCircle2 className="w-4 h-4 text-sky-400" />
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
              <div className="driftwood-card !border-amber-400/50 col-span-7 rounded-3xl p-8 text-center flex flex-col items-center justify-center">
                <div className="h-24 w-24 rounded-3xl bg-amber-500/20 border-2 border-amber-400/55 text-amber-400 flex items-center justify-center shadow-glow mb-4">
                  <Trophy className="w-12 h-12" />
                </div>
                <p className="font-mono text-sm uppercase tracking-[0.28em] text-amber-400">
                  LAST CUP STANDING
                </p>
                <h2 className="mt-2 font-pirate text-6xl lg:text-7xl gold-leaf">
                  {winner?.name ?? "Champion"}
                </h2>
                <div className="mt-3 flex items-center gap-2.5 text-lg text-slate-300">
                  <span>Master of the Cursed Chest ·</span>
                  <RoomMedallion code={room.roomCode} size="sm" />
                </div>

                {canControl && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onPlayAgain}
                    className="gold-button mt-7 inline-flex items-center gap-2.5 rounded-2xl px-8 py-4 font-display text-xl font-bold transition"
                  >
                    <RotateCcw className="w-5 h-5" />
                    Sail Again
                  </button>
                )}
              </div>

              <div className="driftwood-card col-span-5 rounded-3xl p-6">
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-slate-400 mb-4">
                  CREW LEDGER
                </p>
                <ul className="space-y-2.5">
                  {standings.map((p, idx) => (
                    <li
                      key={p.uid}
                      className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                        p.uid === room.winnerUid
                          ? "border-amber-400/50 bg-amber-500/15"
                          : "border-[#25332e] bg-studio-elevated"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-bold text-slate-400 w-5">
                          #{idx + 1}
                        </span>
                        <span className="font-display text-lg font-bold text-parchment">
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
      </ScreenShake>
    </>
  );
}
