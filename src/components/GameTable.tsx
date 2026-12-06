import { useState } from "react";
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
  formatBidText,
  getTotalDiceInPlay,
  isRoomController,
} from "../game/rules";
import { triggerHaptic } from "../services/session";
import type { ChallengeType, DieFace, PlayerHand, Room } from "../types/game";
import { BidControls } from "./BidControls";
import { DieSvg, HiddenDicePips } from "./DieSvg";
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
 * Mobile-first Phone Controller view for Liar's Dice.
 * Shows ONLY the local player's private dice cup (with Tap & Hold to Peek shield),
 * thumb-friendly turn controls, and a VIP Host drawer for the first player.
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
  const [isShaking, setIsShaking] = useState(false);
  const [vipDrawerOpen, setVipDrawerOpen] = useState(false);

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

  const waitingForRollCount = players.filter(
    (p) => p.diceCount > 0 && p.rolledRound < room.roundNumber,
  ).length;

  const diceVisible = !shieldEnabled || isPeeking;

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col max-w-md mx-auto px-3.5 pt-3 pb-72">
      {/* Compact Phone Controller Top Bar */}
      <header className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-xs font-bold tracking-widest text-amber-400">
            {room.roomCode}
          </span>
          <span className="rounded-lg border border-white/10 bg-studio-card px-2.5 py-1 font-mono text-xs text-slate-300 truncate">
            R{room.roundNumber} · {totalDice} dice
          </span>
          {isVip && (
            <button
              type="button"
              onClick={() => setVipDrawerOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-1 font-mono text-[10px] font-bold text-amber-300"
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
            className="rounded-lg border border-white/10 bg-studio-card p-2 text-slate-300 hover:text-white"
            aria-label="Game rules"
          >
            <HelpCircle className="w-4 h-4 text-amber-400" />
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="rounded-lg border border-white/10 bg-studio-card p-2 text-slate-300 hover:text-white"
            aria-label="Leave table"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Collapsible VIP Host Controls Drawer */}
      {isVip && vipDrawerOpen && (
        <section className="mb-3 rounded-2xl border border-amber-400/35 bg-studio-card p-3.5 shadow-studio space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Crown className="w-3.5 h-3.5" /> VIP Host Controls
            </span>
            <button
              type="button"
              onClick={() => setVipDrawerOpen(false)}
              className="text-xs text-slate-400 hover:text-white"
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
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/15 py-2.5 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 transition"
            >
              <FastForward className="w-3.5 h-3.5" />
              Skip {activeTurnPlayer.name}&apos;s AFK Turn
            </button>
          )}

          {otherActivePlayers.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                Remove Disconnected / AFK Player
              </p>
              <div className="flex flex-wrap gap-1.5">
                {otherActivePlayers.map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    disabled={busy}
                    onClick={() => onKickPlayer(p.uid)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/20"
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
        <StageBanner prompt={room.stagePrompt} size="phone" />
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
            {/* Private Dice Cup (Strictly ONLY this player's dice, with Tap & Hold to Peek shield) */}
            <section className="rounded-2xl border border-white/10 bg-studio-card p-4 shadow-studio">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-white">
                    Your Private Cup ({me?.diceCount ?? 0}{" "}
                    {me?.diceCount === 1 ? "Die" : "Dice"})
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {isEliminated
                      ? "You're spectating the rest of this match"
                      : shieldEnabled
                        ? "Shield ON — hold pad below to peek privately"
                        : "Shield OFF — keep your phone tilted away!"}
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
                        ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                        : "border-white/15 bg-studio-elevated text-slate-300"
                    }`}
                  >
                    {shieldEnabled ? (
                      <>
                        <Shield className="w-3.5 h-3.5 text-amber-400" /> Shielded
                      </>
                    ) : (
                      <>
                        <ShieldOff className="w-3.5 h-3.5 text-slate-400" /> Visible
                      </>
                    )}
                  </button>
                )}
              </div>

              {isEliminated ? (
                <div className="rounded-xl bg-studio-elevated py-5 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
                  <Skull className="w-5 h-5 text-slate-500" />
                  <span>Out of dice — watch the showdown on the TV!</span>
                </div>
              ) : room.roundPhase === "rolling" && !hasRolledThisRound ? (
                <div className="space-y-3 text-center">
                  <button
                    type="button"
                    disabled={busy || isShaking}
                    onClick={handleShake}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-amber-500 py-5 font-display text-xl font-bold text-slate-950 shadow-glow hover:bg-amber-400 active:scale-[0.985] transition"
                  >
                    <Dices
                      className={`w-6 h-6 ${isShaking ? "animate-dice-shake" : ""}`}
                    />
                    {isShaking ? "Shaking Cup..." : "Shake & Roll My Cup"}
                  </button>
                  <p className="text-xs text-slate-400">
                    {waitingForRollCount === 1
                      ? "Waiting on 1 player to roll..."
                      : `Waiting on ${waitingForRollCount} players to roll...`}
                  </p>
                </div>
              ) : !hasRolledThisRound ? (
                <div className="rounded-xl bg-studio-elevated py-5 text-center text-xs text-slate-400">
                  Loading your private cup...
                </div>
              ) : (
                <div
                  onPointerDown={startPeek}
                  onPointerUp={stopPeek}
                  onPointerLeave={stopPeek}
                  onPointerCancel={stopPeek}
                  role={shieldEnabled ? "button" : undefined}
                  tabIndex={shieldEnabled ? 0 : undefined}
                  aria-label={
                    shieldEnabled
                      ? "Press and hold to peek at your hidden dice"
                      : "Your rolled dice"
                  }
                  className={`relative select-none touch-none rounded-2xl border py-5 px-3 transition ${
                    diceVisible
                      ? "border-amber-500/35 bg-studio-elevated"
                      : "border-dashed border-amber-500/40 bg-studio-elevated/90 cursor-pointer active:scale-[0.99]"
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
                    <div className="flex flex-col items-center justify-center gap-2 py-1 text-center">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-400">
                        <Eye className="w-5 h-5" />
                      </div>
                      <p className="font-display text-base font-bold text-amber-200">
                        Tap &amp; Hold to Peek
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Release to shield your {myHand?.dice.length ?? me.diceCount}{" "}
                        dice from couch neighbors
                      </p>
                    </div>
                  )}
                </div>
              )}

              {room.roundPhase === "rolling" && hasRolledThisRound && (
                <div className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  Cup locked! Waiting on {waitingForRollCount} more{" "}
                  {waitingForRollCount === 1 ? "player" : "players"}...
                </div>
              )}
            </section>

            {/* Compact Current Bid Summary (mirrors public TV state) */}
            {room.roundPhase === "bidding" && (
              <section className="rounded-2xl border border-white/10 bg-studio-card p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                    Current Bid to Beat
                  </span>
                  {room.settings.wildOnes && (
                    <span className="font-mono text-[10px] text-amber-300">
                      ★ 1s Wild
                    </span>
                  )}
                </div>

                {room.currentBid ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-studio-elevated border border-white/5 px-3.5 py-2.5">
                    <div>
                      <p className="font-display text-2xl font-bold text-white leading-tight">
                        <span className="font-mono text-amber-400">
                          {room.currentBid.quantity}×
                        </span>{" "}
                        {room.currentBid.quantity === 1
                          ? FACE_SINGULAR[room.currentBid.face]
                          : FACE_NAMES[room.currentBid.face]}
                      </p>
                      <p className="text-xs text-slate-400">
                        by{" "}
                        <span className="text-slate-200 font-medium">
                          {room.players[room.currentBid.bidderUid]?.name ?? "Player"}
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
                  <p className="rounded-xl border border-dashed border-white/10 bg-studio-elevated/60 px-3 py-3 text-center text-xs text-slate-400">
                    No bid yet —{" "}
                    <span className="text-white font-semibold">
                      {activeTurnPlayer?.name ?? "First player"}
                    </span>{" "}
                    opens Round {room.roundNumber}.
                  </p>
                )}
              </section>
            )}

            {/* Compact Table Roster (Public dice counts only) */}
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
                    className={`rounded-xl border px-3 py-2 transition ${
                      isTurn
                        ? "border-amber-400 bg-amber-500/15"
                        : eliminated
                          ? "border-white/5 bg-studio-elevated/40 opacity-45"
                          : "border-white/10 bg-studio-card/80"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1 min-w-0">
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                          eliminated
                            ? "bg-slate-600"
                            : player.isConnected
                              ? "bg-emerald-400"
                              : "bg-red-400"
                        }`}
                      />
                      <span className="truncate text-xs font-semibold text-white">
                        {player.name}
                        {isMe && <span className="text-amber-400"> · You</span>}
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
                          Out
                        </span>
                      ) : (
                        <HiddenDicePips
                          count={player.diceCount}
                          max={room.settings.startingDice}
                        />
                      )}
                      {isTurn && (
                        <span className="font-mono text-[10px] font-bold text-amber-300">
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
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-studio-bg/95 backdrop-blur-md px-3.5 pt-3 safe-bottom">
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
              <div className="rounded-2xl border border-white/10 bg-studio-card px-4 py-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-200 truncate">
                      Waiting for{" "}
                      <span className="font-bold text-amber-400">
                        {activeTurnPlayer?.name ?? "next player"}
                      </span>
                      ...
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {room.currentBid
                        ? `Current bid: ${formatBidText(room.currentBid)}`
                        : "Waiting for the opening bid"}
                    </p>
                  </div>

                  {isVip && (
                    <button
                      type="button"
                      onClick={() => setVipDrawerOpen((prev) => !prev)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 font-mono text-[11px] font-bold text-amber-300"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      VIP
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
