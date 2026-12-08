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
 * Mobile-first Phone Controller view for Liar's Dice (Haunted Isla de Muerta theme).
 * Preserves strictly private dice under privateHands/{uid}, thumb-reachable bottom dock,
 * and Tap & Hold to Peek spectral skull shield.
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
        className="relative z-10 flex min-h-[100dvh] flex-col max-w-md mx-auto px-3.5 pt-3 pb-72"
      >
        {/* Compact Phone Controller Top Bar */}
        <header className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <RoomMedallion code={room.roomCode} size="sm" />
            <span className="rounded-lg border border-[#2a3833] bg-studio-card/90 px-2.5 py-1 font-mono text-xs text-parchment truncate">
              R{room.roundNumber} · {totalDice} bones
            </span>
            {isVip && (
              <button
                type="button"
                onClick={() => setVipDrawerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2 py-1 font-mono text-[10px] font-bold text-amber-300 shrink-0"
              >
                <Crown className="w-3 h-3" />
                CAPTAIN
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
              className="rounded-lg border border-[#2a3833] bg-studio-card/90 p-2 text-parchment hover:border-amber-400/40"
              aria-label="Game rules"
            >
              <HelpCircle className="w-4 h-4 text-amber-400" />
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="rounded-lg border border-[#2a3833] bg-studio-card/90 p-2 text-slate-300 hover:text-parchment"
              aria-label="Leave table"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Collapsible Captain (VIP) Host Controls Drawer */}
        {isVip && vipDrawerOpen && (
          <section className="driftwood-card !border-amber-400/40 mb-3 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <Crown className="w-3.5 h-3.5" /> Captain&apos;s Command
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
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2.5 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 transition"
              >
                <FastForward className="w-3.5 h-3.5" />
                Skip {activeTurnPlayer.name}&apos;s Idle Turn
              </button>
            )}

            {otherActivePlayers.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Cast Adrift (Kick Idle Sailor)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {otherActivePlayers.map((p) => (
                    <button
                      key={p.uid}
                      type="button"
                      disabled={busy}
                      onClick={() => onKickPlayer(p.uid)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/20"
                    >
                      <UserX className="w-3 h-3 text-red-400" />
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Compact Stage Director Prompt */}
        <div className="mb-3">
          <StageBanner prompt={activeStagePrompt} size="phone" />
        </div>

        {/* Main Controller Body */}
        <main className="space-y-3 flex-1">
          {room.roundPhase === "reveal" ? (
            <RevealPanel
              room={room}
              hands={room.revealedHands ?? {}}
              uid={uid}
              onAdvance={onAdvanceAfterReveal}
              busy={busy}
            />
          ) : (
            <>
              {/* Stitched-Leather & Driftwood Private Dice Cup */}
              <section
                className={`leather-cup rounded-2xl p-4 pt-5 ${
                  cupRattling || isShaking ? "animate-cup-rattle" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="font-display text-sm font-bold text-parchment">
                      Yer Leather Cup ({me?.diceCount ?? 0}{" "}
                      {me?.diceCount === 1 ? "Bone" : "Bones"})
                    </h2>
                    <p className="text-[11px] text-amber-100/65">
                      {isEliminated
                        ? "Claimed by the deep — watch the reckonin' on TV"
                        : shieldEnabled
                          ? "Hold the bar below — bones appear above yer thumb"
                          : "Cup tipped — shield yer phone from nearby eyes!"}
                    </p>
                  </div>

                  {!isEliminated && hasRolledThisRound && (
                    <button
                      type="button"
                      onClick={() => {
                        setShieldEnabled((prev) => !prev);
                        setIsPeeking(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        shieldEnabled
                          ? "border-sky-400/50 bg-sky-500/15 text-sky-200"
                          : "border-amber-500/35 bg-black/35 text-amber-200"
                      }`}
                    >
                      {shieldEnabled ? (
                        <>
                          <Shield className="w-3.5 h-3.5 text-sky-300" /> Shielded
                        </>
                      ) : (
                        <>
                          <ShieldOff className="w-3.5 h-3.5 text-amber-300" /> Visible
                        </>
                      )}
                    </button>
                  )}
                </div>

                {isEliminated ? (
                  <div className="rounded-xl bg-black/35 border border-white/5 py-5 text-center text-xs text-slate-300 flex flex-col items-center gap-1.5">
                    <Skull className="w-5 h-5 text-sky-400/75" />
                    <span>Out o&apos; bones — watch the showdown on the TV!</span>
                  </div>
                ) : room.roundPhase === "rolling" && !hasRolledThisRound ? (
                  <div className="space-y-3 text-center">
                    <button
                      type="button"
                      disabled={busy || isShaking}
                      onClick={handleShake}
                      className="gold-button w-full inline-flex items-center justify-center gap-2.5 rounded-2xl py-5 font-pirate text-2xl tracking-wide active:scale-[0.985] transition"
                    >
                      <Dices
                        className={`w-6 h-6 ${isShaking ? "animate-dice-shake" : ""}`}
                      />
                      {isShaking ? "Rattlin' Bones..." : "Shake & Roll My Cup"}
                    </button>
                    <p className="text-xs text-amber-100/70">
                      {waitingForRollCount === 1
                        ? "Awaitin' 1 sailor to slam their cup..."
                        : `Awaitin' ${waitingForRollCount} sailors to slam their cups...`}
                    </p>
                  </div>
                ) : !hasRolledThisRound ? (
                  <div className="rounded-xl bg-black/35 py-5 text-center text-xs text-slate-300">
                    Summonin&apos; yer secret bones...
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {/* Unobstructed Dice Display Window (kept clear above the thumb hold bar) */}
                    <div
                      onClick={shieldEnabled && !diceVisible ? nudgePeekBar : undefined}
                      className={`relative min-h-[84px] flex items-center justify-center rounded-2xl border px-3 py-4 transition ${
                        diceVisible
                          ? "border-amber-400/50 bg-black/50 shadow-inner"
                          : "border-dashed border-sky-400/40 bg-black/40"
                      }`}
                    >
                      {diceVisible && myHand ? (
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          {myHand.dice.map((die, idx) => (
                            <DieSvg
                              key={`${room.roundNumber}-${idx}`}
                              value={die}
                              size="md"
                              wildOneAccent={room.settings.wildOnes && die === 1}
                              shaking={isShaking}
                              animatePop={!isShaking}
                              delayMs={idx * 35}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-2 text-center">
                          <HiddenDicePips
                            count={myHand?.dice.length ?? me.diceCount}
                            max={room.settings.startingDice}
                            size="lg"
                          />
                          <p className="font-mono text-[11px] text-sky-200/75">
                            {myHand?.dice.length ?? me.diceCount} veiled{" "}
                            {(myHand?.dice.length ?? me.diceCount) === 1 ? "bone" : "bones"} — hold bar below
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Dedicated Thumb-Hold Bar below the dice so fingers never cover them */}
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
                        className={`w-full select-none touch-none flex items-center justify-center gap-3 rounded-xl border px-4 py-3 transition ${
                          isPeeking
                            ? "border-sky-300 bg-sky-500/25 shadow-[0_0_22px_rgba(45,212,191,0.4)] scale-[0.99]"
                            : hintPulse
                              ? "border-sky-300 bg-sky-500/20 animate-spectral-glow"
                              : "border-sky-400/45 bg-black/45 hover:border-sky-300/70"
                        }`}
                      >
                        <span className="spectral-pad animate-spectral-glow relative inline-flex h-8 w-8 shrink-0 items-center justify-center text-sky-300">
                          <SkullCutlassIcon className="w-4 h-4" />
                          <Eye className="w-3 h-3 absolute -bottom-0.5 -right-0.5 text-sky-200" />
                        </span>
                        <span className="text-left">
                          <span className="block font-pirate text-lg leading-none spectral-text">
                            {isPeeking ? "Peeking Above — Release to Hide" : "Hold Here to Peek"}
                          </span>
                          <span className="block mt-0.5 text-[10px] font-mono text-amber-100/65">
                            {isPeeking
                              ? "Lift finger to veil yer bones"
                              : "Dice appear clear above yer thumb"}
                          </span>
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {room.roundPhase === "rolling" && hasRolledThisRound && (
                  <div className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-sky-500/15 border border-sky-400/40 px-3 py-2 text-xs font-semibold text-sky-200">
                    <CheckCircle2 className="w-4 h-4 text-sky-300" />
                    Cup slammed down! Awaitin&apos; {waitingForRollCount} more{" "}
                    {waitingForRollCount === 1 ? "sailor" : "sailors"}...
                  </div>
                )}
              </section>

              {/* Weathered Parchment Wager Plank (mirrors public TV state) */}
              {room.roundPhase === "bidding" && (
                <section className="parchment rounded-2xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest ink-soft">
                      Captain&apos;s Log · Wager to Beat
                    </span>
                    {room.settings.wildOnes && (
                      <span className="rounded-full bg-[#2a1d10]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0f5e56]">
                        ★ 1s WILD
                      </span>
                    )}
                  </div>

                  {room.currentBid ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#5c4020]/30 bg-black/[0.06] px-3.5 py-2.5">
                      <div>
                        <p className="font-pirate text-3xl ink leading-none">
                          <span className="font-mono text-2xl font-bold text-[#8a4503]">
                            {room.currentBid.quantity}×
                          </span>{" "}
                          {room.currentBid.quantity === 1
                            ? FACE_SINGULAR[room.currentBid.face]
                            : FACE_NAMES[room.currentBid.face]}
                        </p>
                        <p className="mt-1 text-xs ink-soft">
                          staked by{" "}
                          <span className="ink font-semibold">
                            {room.players[room.currentBid.bidderUid]?.name ?? "Sailor"}
                          </span>
                        </p>
                      </div>
                      <DieSvg
                        value={room.currentBid.face}
                        size="md"
                        wildOneAccent={
                          room.settings.wildOnes && room.currentBid.face === 1
                        }
                      />
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-[#5c4020]/35 bg-black/[0.04] px-3 py-3 text-center text-xs ink-soft">
                      No wager staked yet —{" "}
                      <span className="ink font-semibold">
                        {activeTurnPlayer?.name ?? "First sailor"}
                      </span>{" "}
                      opens Round {room.roundNumber}.
                    </p>
                  )}
                </section>
              )}

              {/* Compact Barnacle Crew Roster (Public bone counts only) */}
              <section
                className="grid grid-cols-2 gap-2"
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
                      className={`nameplate rounded-xl px-3 py-2 transition ${
                        isTurn
                          ? "nameplate-active animate-spectral-glow"
                          : eliminated
                            ? "opacity-40"
                            : ""
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 min-w-0">
                        <span
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                            eliminated
                              ? "bg-slate-600"
                              : player.isConnected
                                ? "bg-sky-400"
                                : "bg-red-400"
                          }`}
                        />
                        <span className="truncate text-xs font-semibold text-parchment">
                          {player.name}
                          {isMe && <span className="text-amber-400"> · Ye</span>}
                        </span>
                        {player.uid === room.vipUid && (
                          <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                        )}
                        {player.isBot && (
                          <Bot className="w-3 h-3 text-sky-400 shrink-0" />
                        )}
                      </div>

                      <div className="flex items-center justify-between">
                        {eliminated ? (
                          <span className="font-mono text-[10px] uppercase text-slate-500">
                            Cursed
                          </span>
                        ) : (
                          <HiddenDicePips
                            count={player.diceCount}
                            max={room.settings.startingDice}
                          />
                        )}
                        {isTurn && (
                          <span className="font-mono text-[10px] font-bold spectral-text">
                            TURN
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            </>
          )}
        </main>

        {/* Pinned Bottom Thumb Dock */}
        {room.roundPhase === "bidding" && (
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#25332e] bg-[#060b0a]/95 backdrop-blur-md px-3.5 pt-3 safe-bottom">
            <div className="max-w-md mx-auto">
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
                <div className="driftwood-card rounded-2xl px-4 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-parchment truncate">
                        Awaitin&apos;{" "}
                        <span className="font-bold spectral-text">
                          {activeTurnPlayer?.name ?? "next sailor"}
                        </span>
                        ...
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {room.currentBid
                          ? `Current wager: ${formatBidText(room.currentBid)}`
                          : "Awaitin' the openin' wager"}
                      </p>
                    </div>

                    {isVip && (
                      <button
                        type="button"
                        onClick={() => setVipDrawerOpen((prev) => !prev)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 font-mono text-[11px] font-bold text-amber-300"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        CAPTAIN
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </ScreenShake>
    </>
  );
}
