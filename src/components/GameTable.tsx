import { useEffect, useMemo, useState } from "react";
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Dices,
  Eye,
  FastForward,
  HelpCircle,
  LogOut,
  Shield,
  ShieldOff,
  Skull,
  UserX,
} from "lucide-react";
import {
  FACE_NAMES,
  FACE_SINGULAR,
  buildOutcomeStagePrompt,
  formatBidText,
  getActiveUids,
  getTotalDiceInPlay,
  isRoomController,
  resolveChallenge,
} from "../game/rules";
import { triggerHaptic } from "../services/session";
import type { ChallengeType, DieFace, PlayerHand, Room } from "../types/game";
import { BidControls } from "./BidControls";
import { DieSvg, HiddenDicePips } from "./DieSvg";
import {
  ChallengeOverlay,
  RoomMedallion,
  ScreenShake,
  SkullCutlassIcon,
  useChallengeFlash,
  useRoundStartRattle,
} from "./PirateUi";
import { RevealPanel } from "./RevealPanel";
import { StageBanner } from "./StageBanner";

interface GameTableProps {
  room: Room;
  myHand: PlayerHand | null;
  uid: string;
  onRollMyCup: () => Promise<void>;
  onPlaceBid: (quantity: number, face: DieFace) => Promise<void>;
  onChallenge: (type: ChallengeType) => Promise<void>;
  onAdvanceAfterReveal: () => Promise<void>;
  onSkipAfkTurn: () => Promise<void>;
  onKickPlayer: (targetUid: string) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onOpenRules: () => void;
  busy: boolean;
}

/**
 * Single-screen, zero-scroll mobile Phone Controller for Liar's Dice.
 */
export function GameTable({
  room,
  myHand,
  uid,
  onRollMyCup,
  onPlaceBid,
  onChallenge,
  onAdvanceAfterReveal,
  onSkipAfkTurn,
  onKickPlayer,
  onLeaveRoom,
  onOpenRules,
  busy,
}: GameTableProps) {
  const [shieldEnabled, setShieldEnabled] = useState(true);
  const [isPeeking, setIsPeeking] = useState(false);
  const [hintPulse, setHintPulse] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [vipDrawerOpen, setVipDrawerOpen] = useState(false);

  // Guarantee dice re-veil on pointer release anywhere on screen or app switch
  useEffect(() => {
    if (!isPeeking) return;
    const stop = () => setIsPeeking(false);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [isPeeking]);

  const challengeFlash = useChallengeFlash(room);
  const cupRattling = useRoundStartRattle(room.roundPhase, room.roundNumber);

  const me = room.players[uid];
  const isVip = isRoomController(room, uid);
  const hasRolledThisRound =
    Boolean(me) &&
    me.rolledRound === room.roundNumber &&
    myHand?.roundNumber === room.roundNumber;

  const isEliminated = !me || me.diceCount <= 0;
  const isMyTurn =
    room.roundPhase === "bidding" && room.currentTurnUid === uid && !isEliminated;

  const totalDice = getTotalDiceInPlay(room.players);
  const activeUids = useMemo(() => getActiveUids(room), [room]);
  const revealOutcome = useMemo(() => {
    if (room.roundPhase !== "reveal" || !room.challenge) return null;
    const hands = room.revealedHands ?? {};
    const allLoaded =
      activeUids.length > 0 &&
      activeUids.every((id) => hands[id] && hands[id].roundNumber === room.roundNumber);
    return allLoaded ? resolveChallenge(room, hands) : null;
  }, [room, activeUids]);

  const activeStagePrompt =
    room.roundPhase === "reveal" && revealOutcome
      ? buildOutcomeStagePrompt(room, revealOutcome)
      : room.stagePrompt;

  const players = room.turnOrder
    .map((id) => room.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const activeTurnPlayer = room.currentTurnUid
    ? room.players[room.currentTurnUid]
    : null;

  const otherActivePlayers = players.filter(
    (p) => p.uid !== uid && p.diceCount > 0,
  );

  const handleShake = async () => {
    if (isShaking || busy || isEliminated) return;
    setIsShaking(true);
    triggerHaptic([30, 30, 50]);
    try {
      await onRollMyCup();
    } finally {
      window.setTimeout(() => setIsShaking(false), 580);
    }
  };

  const handleBid = async (quantity: number, face: DieFace) => {
    triggerHaptic(20);
    await onPlaceBid(quantity, face);
  };

  const handleChallenge = async (type: ChallengeType) => {
    triggerHaptic([60, 40, 80]);
    await onChallenge(type);
  };

  const startPeek = () => {
    if (!shieldEnabled) return;
    triggerHaptic(12);
    setIsPeeking(true);
  };

  const stopPeek = () => {
    setIsPeeking(false);
  };

  const nudgePeekBar = () => {
    if (!shieldEnabled || isPeeking) return;
    triggerHaptic(8);
    setHintPulse(true);
    window.setTimeout(() => setHintPulse(false), 600);
  };

  const waitingForRollCount = players.filter(
    (p) => p.diceCount > 0 && p.rolledRound < room.roundNumber,
  ).length;

  const diceVisible = !shieldEnabled || isPeeking;

  return (
    <>
      <ChallengeOverlay flash={challengeFlash} size="phone" />

      <ScreenShake
        active={Boolean(challengeFlash)}
        className="relative z-10 h-[100dvh] w-full overflow-hidden flex flex-col justify-between max-w-md mx-auto px-3 pt-2.5 safe-bottom gap-2"
      >
        {/* Compact Top Bar */}
        <header className="shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <RoomMedallion code={room.roomCode} size="xs" />
            <span className="rounded-lg border border-[#2a3833] bg-studio-card/90 px-2 py-1 font-mono text-[11px] text-parchment truncate">
              R{room.roundNumber} · {totalDice}
            </span>
            {isVip && (
              <button
                type="button"
                onClick={() => setVipDrawerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2 py-1 font-mono text-[10px] font-bold text-amber-300 shrink-0"
              >
                <Crown className="w-3 h-3" />
                VIP
                {vipDrawerOpen ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenRules}
              className="rounded-lg border border-[#2a3833] bg-studio-card/90 p-1.5 text-parchment hover:border-amber-400/40"
              aria-label="Game rules"
            >
              <HelpCircle className="w-4 h-4 text-amber-400" />
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="rounded-lg border border-[#2a3833] bg-studio-card/90 p-1.5 text-slate-300 hover:text-parchment"
              aria-label="Leave table"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Floating VIP Host Controls Drawer (does not push page layout) */}
        {isVip && vipDrawerOpen && (
          <section className="driftwood-card !border-amber-400/45 absolute top-12 inset-x-3 z-30 rounded-2xl p-3.5 space-y-2.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <Crown className="w-3.5 h-3.5" /> Host Controls
              </span>
              <button
                type="button"
                onClick={() => setVipDrawerOpen(false)}
                className="text-xs text-slate-400 hover:text-parchment"
              >
                Close
              </button>
            </div>

            {room.roundPhase === "bidding" && activeTurnPlayer && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  triggerHaptic(20);
                  void onSkipAfkTurn();
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 transition"
              >
                <FastForward className="w-3.5 h-3.5" />
                Skip {activeTurnPlayer.name}
              </button>
            )}

            {otherActivePlayers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {otherActivePlayers.map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    disabled={busy}
                    onClick={() => onKickPlayer(p.uid)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-200 hover:bg-red-500/20"
                  >
                    <UserX className="w-3 h-3 text-red-400" />
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Phase Header OR Compact Parchment Bid Plank */}
        {room.roundPhase === "bidding" ? (
          <section className="parchment shrink-0 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
            {room.currentBid ? (
              <>
                <div className="min-w-0">
                  <p className="font-pirate text-2xl ink leading-none truncate">
                    <span className="font-mono text-xl font-bold text-[#8a4503]">
                      {room.currentBid.quantity}×
                    </span>{" "}
                    {room.currentBid.quantity === 1
                      ? FACE_SINGULAR[room.currentBid.face]
                      : FACE_NAMES[room.currentBid.face]}
                  </p>
                  <p className="text-[11px] ink-soft truncate">
                    by{" "}
                    <span className="ink font-semibold">
                      {room.players[room.currentBid.bidderUid]?.name ?? "Player"}
                    </span>
                    {room.settings.wildOnes && " · ★ 1s Wild"}
                  </p>
                </div>
                <DieSvg
                  value={room.currentBid.face}
                  size="sm"
                  wildOneAccent={
                    room.settings.wildOnes && room.currentBid.face === 1
                  }
                />
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-2 py-1">
                <p className="text-xs font-semibold ink truncate">
                  {activeTurnPlayer?.name ?? "First player"} opens Round{" "}
                  {room.roundNumber}
                </p>
                {room.settings.wildOnes && (
                  <span className="shrink-0 font-mono text-[10px] font-bold text-[#0f5e56]">
                    ★ 1s Wild
                  </span>
                )}
              </div>
            )}
          </section>
        ) : (
          <div className="shrink-0">
            <StageBanner prompt={activeStagePrompt} size="phone" />
          </div>
        )}

        {/* Main Middle Stage (never causes page scroll) */}
        {room.roundPhase === "reveal" ? (
          <main className="flex-1 min-h-0 flex flex-col">
            <RevealPanel
              room={room}
              hands={room.revealedHands ?? {}}
              uid={uid}
              onAdvance={onAdvanceAfterReveal}
              busy={busy}
            />
          </main>
        ) : (
          <main className="flex-1 min-h-0 flex flex-col justify-evenly gap-2">
            {/* Compact Crew Strip (single-line pills) */}
            <section
              className={`grid gap-1.5 ${
                players.length > 4 ? "grid-cols-3" : "grid-cols-2"
              }`}
              aria-label="Players at the table"
            >
              {players.map((player) => {
                const eliminated = player.diceCount <= 0;
                const isTurn =
                  room.roundPhase === "bidding" &&
                  room.currentTurnUid === player.uid &&
                  !eliminated;
                const isMe = player.uid === uid;

                return (
                  <div
                    key={player.uid}
                    className={`nameplate rounded-lg px-2 py-1.5 flex items-center justify-between gap-1.5 min-w-0 ${
                      isTurn
                        ? "nameplate-active animate-spectral-glow"
                        : eliminated
                          ? "opacity-40"
                          : ""
                    }`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      {player.uid === room.vipUid && (
                        <Crown className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                      )}
                      {player.isBot && (
                        <Bot className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                      )}
                      <span
                        className={`truncate text-[11px] font-semibold ${
                          isTurn ? "spectral-text" : "text-parchment"
                        }`}
                      >
                        {player.name}
                        {isMe && <span className="text-amber-400">*</span>}
                      </span>
                    </div>

                    {eliminated ? (
                      <Skull className="w-3 h-3 text-slate-500 shrink-0" />
                    ) : (
                      <span className="shrink-0 font-mono text-[11px] font-bold text-amber-300">
                        {player.diceCount}
                      </span>
                    )}
                  </div>
                );
              })}
            </section>

            {/* Stitched-Leather Private Cup */}
            <section
              className={`leather-cup rounded-2xl p-3 pt-3.5 ${
                cupRattling || isShaking ? "animate-cup-rattle" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-parchment">
                  Yer Cup ({me?.diceCount ?? 0})
                </h2>

                {!isEliminated && hasRolledThisRound && (
                  <button
                    type="button"
                    onClick={() => {
                      setShieldEnabled((prev) => !prev);
                      setIsPeeking(false);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      shieldEnabled
                        ? "border-sky-400/50 bg-sky-500/15 text-sky-200"
                        : "border-amber-500/35 bg-black/35 text-amber-200"
                    }`}
                  >
                    {shieldEnabled ? (
                      <>
                        <Shield className="w-3 h-3 text-sky-300" /> Shielded
                      </>
                    ) : (
                      <>
                        <ShieldOff className="w-3 h-3 text-amber-300" /> Visible
                      </>
                    )}
                  </button>
                )}
              </div>

              {isEliminated ? (
                <div className="rounded-xl bg-black/35 border border-white/5 py-4 text-center text-xs text-slate-300 flex items-center justify-center gap-2">
                  <Skull className="w-4 h-4 text-sky-400/75" />
                  <span>Eliminated</span>
                </div>
              ) : room.roundPhase === "rolling" && !hasRolledThisRound ? (
                <div className="space-y-2 text-center">
                  <button
                    type="button"
                    disabled={busy || isShaking}
                    onClick={handleShake}
                    className="gold-button w-full inline-flex items-center justify-center gap-2 rounded-xl py-4 font-pirate text-2xl tracking-wide active:scale-[0.985] transition"
                  >
                    <Dices
                      className={`w-6 h-6 ${isShaking ? "animate-dice-shake" : ""}`}
                    />
                    {isShaking ? "Rolling..." : "Shake & Roll"}
                  </button>
                  <p className="text-[11px] text-amber-100/70">
                    Waiting on {waitingForRollCount}
                  </p>
                </div>
              ) : !hasRolledThisRound ? (
                <div className="rounded-xl bg-black/35 py-4 text-center text-xs text-slate-300">
                  Loading cup...
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Unobstructed Dice Window */}
                  <div
                    onClick={shieldEnabled && !diceVisible ? nudgePeekBar : undefined}
                    className={`relative min-h-[60px] flex items-center justify-center rounded-xl border px-2 py-2.5 transition ${
                      diceVisible
                        ? "border-amber-400/50 bg-black/50 shadow-inner"
                        : "border-dashed border-sky-400/40 bg-black/40"
                    }`}
                  >
                    {diceVisible && myHand ? (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {myHand.dice.map((die, idx) => (
                          <DieSvg
                            key={`${room.roundNumber}-${idx}`}
                            value={die}
                            size="sm"
                            wildOneAccent={room.settings.wildOnes && die === 1}
                            shaking={isShaking}
                            animatePop={!isShaking}
                            delayMs={idx * 35}
                          />
                        ))}
                      </div>
                    ) : (
                      <HiddenDicePips
                        count={myHand?.dice.length ?? me.diceCount}
                        max={room.settings.startingDice}
                        size="lg"
                      />
                    )}
                  </div>

                  {/* Thumb-Hold Bar below dice */}
                  {shieldEnabled && (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        startPeek();
                      }}
                      onPointerUp={stopPeek}
                      onPointerCancel={stopPeek}
                      onKeyDown={(e) => {
                        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                          e.preventDefault();
                          startPeek();
                        }
                      }}
                      onKeyUp={(e) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          stopPeek();
                        }
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      aria-label="Press and hold here to peek at your dice above"
                      className={`w-full select-none touch-none flex items-center justify-center gap-2.5 rounded-xl border px-4 py-2 transition ${
                        isPeeking
                          ? "border-sky-300 bg-sky-500/25 shadow-[0_0_22px_rgba(45,212,191,0.4)] scale-[0.99]"
                          : hintPulse
                            ? "border-sky-300 bg-sky-500/20 animate-spectral-glow"
                            : "border-sky-400/45 bg-black/45 hover:border-sky-300/70"
                      }`}
                    >
                      <span className="spectral-pad animate-spectral-glow relative inline-flex h-7 w-7 shrink-0 items-center justify-center text-sky-300">
                        <SkullCutlassIcon className="w-3.5 h-3.5" />
                        <Eye className="w-2.5 h-2.5 absolute -bottom-0.5 -right-0.5 text-sky-200" />
                      </span>
                      <span className="font-pirate text-lg leading-none spectral-text">
                        {isPeeking ? "Release to Hide" : "Hold to Peek"}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {room.roundPhase === "rolling" && hasRolledThisRound && (
                <div className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-sky-500/15 border border-sky-400/40 px-3 py-1.5 text-[11px] font-semibold text-sky-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />
                  Locked · waiting on {waitingForRollCount}
                </div>
              )}
            </section>
          </main>
        )}

        {/* Bottom Action Dock (pinned inside 100dvh flex column, never overlaps) */}
        {room.roundPhase === "bidding" && (
          <footer className="shrink-0">
            {isMyTurn ? (
              <BidControls
                currentBid={room.currentBid}
                totalDiceInPlay={totalDice}
                wildOnes={room.settings.wildOnes}
                allowSpotOn={room.settings.allowSpotOn}
                onPlaceBid={handleBid}
                onChallenge={handleChallenge}
                busy={busy}
              />
            ) : (
              <div className="driftwood-card rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-parchment truncate">
                  Waiting for{" "}
                  <span className="font-bold spectral-text">
                    {activeTurnPlayer?.name ?? "next player"}
                  </span>
                  {room.currentBid ? ` · ${formatBidText(room.currentBid)}` : ""}
                </p>

                {isVip && (
                  <button
                    type="button"
                    onClick={() => setVipDrawerOpen((prev) => !prev)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 font-mono text-[10px] font-bold text-amber-300"
                  >
                    <Crown className="w-3 h-3" />
                    VIP
                  </button>
                )}
              </div>
            )}
          </footer>
        )}
      </ScreenShake>
    </>
  );
}
