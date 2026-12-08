import { ArrowRight } from "lucide-react";
import {
  formatBidText,
  getActiveUids,
  isDieMatchingBid,
  isRoomController,
  resolveChallenge,
} from "../game/rules";
import { formatRevealVerdict, pirateSubtext } from "../theme/pirateVoice";
import type { PlayerHand, Room } from "../types/game";
import { DieSvg } from "./DieSvg";

interface RevealPanelProps {
  room: Room;
  hands: Record<string, PlayerHand>;
  uid: string;
  onAdvance: () => Promise<void>;
  busy: boolean;
}

export function RevealPanel({
  room,
  hands,
  uid,
  onAdvance,
  busy,
}: RevealPanelProps) {
  const challenge = room.challenge;
  if (!challenge) return null;

  const activeUids = getActiveUids(room);
  const allHandsLoaded = activeUids.every(
    (id) => hands[id] && hands[id].roundNumber === room.roundNumber,
  );
  const outcome = allHandsLoaded ? resolveChallenge(room, hands) : null;

  const challengerName = room.players[challenge.challengerUid]?.name ?? "Sailor";
  const canAdvance =
    isRoomController(room, uid) || uid === challenge.challengerUid;

  const willEndMatch =
    outcome !== null &&
    activeUids.filter((id) => {
      const p = room.players[id];
      if (!p) return false;
      const lost = outcome.loserUids.includes(id) ? 1 : 0;
      const gained = outcome.gainerUid === id ? 1 : 0;
      return p.diceCount - lost + gained > 0;
    }).length <= 1;

  return (
    <section className="driftwood-card flex-1 min-h-0 flex flex-col justify-between rounded-2xl p-3 gap-2">
      {/* Compact Tally & Outcome Summary */}
      <div
        className={`shrink-0 rounded-xl border px-3 py-2 text-center ${
          !outcome
            ? "border-[#2a3833] bg-studio-elevated"
            : outcome.type === "spot_on" && outcome.challengerWon
              ? "border-sky-400/55 bg-sky-500/15"
              : outcome.challengerWon
                ? "border-emerald-400/50 bg-emerald-500/15"
                : "border-red-500/55 bg-[#450a18]/75"
        }`}
      >
        {outcome ? (
          <>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <h2 className="font-pirate text-2xl leading-none text-white">
                {formatRevealVerdict(room, outcome)}
              </h2>
              <span className="rounded-full bg-black/40 border border-white/10 px-2.5 py-0.5 font-mono text-[11px] text-parchment">
                {outcome.actualCount} / {challenge.bid.quantity}×{" "}
                {outcome.wildsCounted > 0 && `(${outcome.wildsCounted}★)`}
              </span>
            </div>
            <p className="mt-1 text-xs text-parchment/85">
              {pirateSubtext(outcome.detail)}
            </p>
          </>
        ) : (
          <p className="text-xs text-slate-300 py-1">
            {challengerName} called{" "}
            {challenge.type === "liar" ? "LIAR!" : "SPOT ON!"} on{" "}
            {formatBidText(challenge.bid)} — revealing cups...
          </p>
        )}
      </div>

      {/* Revealed Cups List (scrolls internally only if 6+ players) */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
        {activeUids.map((playerUid, playerIdx) => {
          const player = room.players[playerUid];
          const hand = hands[playerUid];
          const isLoser = outcome?.loserUids.includes(playerUid);
          const isGainer = outcome?.gainerUid === playerUid;

          return (
            <div
              key={playerUid}
              className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 ${
                isLoser
                  ? "border-red-500/50 bg-[#3a0712]/60"
                  : isGainer
                    ? "border-sky-400/50 bg-sky-500/15"
                    : "border-[#25332e] bg-studio-elevated"
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-parchment">
                  {player?.name}
                  {playerUid === uid && (
                    <span className="ml-1 text-amber-400">(Ye)</span>
                  )}
                </p>
                <div className="flex items-center gap-1 mt-0.5">
                  {playerUid === challenge.bidderUid && (
                    <span className="rounded bg-amber-500/20 px-1 py-0.5 font-mono text-[9px] text-amber-300">
                      BID
                    </span>
                  )}
                  {playerUid === challenge.challengerUid && (
                    <span className="rounded bg-red-500/20 px-1 py-0.5 font-mono text-[9px] text-red-200">
                      CALL
                    </span>
                  )}
                  {isLoser && (
                    <span className="font-mono text-[10px] font-bold text-red-400">
                      -1 DIE
                    </span>
                  )}
                  {isGainer && (
                    <span className="font-mono text-[10px] font-bold text-sky-300">
                      +1 DIE
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-1 shrink-0">
                {hand ? (
                  hand.dice.map((die, dieIdx) => {
                    const match = isDieMatchingBid(
                      die,
                      challenge.bid.face,
                      room.settings.wildOnes,
                    );
                    const highlight =
                      match === "exact"
                        ? "exact"
                        : match === "wild"
                          ? "wild"
                          : "dim";
                    return (
                      <DieSvg
                        key={`${playerUid}-${dieIdx}`}
                        value={die}
                        size="sm"
                        highlight={highlight}
                        animatePop
                        delayMs={(playerIdx * 2 + dieIdx) * 35}
                      />
                    );
                  })
                ) : (
                  <span className="text-[11px] text-slate-500">...</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Advance Button */}
      {outcome && (
        <div className="shrink-0">
          {canAdvance ? (
            <button
              type="button"
              disabled={busy}
              onClick={onAdvance}
              className="gold-button w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 font-display text-sm font-bold disabled:opacity-40 active:scale-[0.985] transition"
            >
              {willEndMatch ? "Claim Winner" : "Next Round"}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <p className="text-center text-xs text-slate-400 py-1">
              Waiting for{" "}
              <span className="text-amber-400 font-medium">
                {room.vipUid ? room.players[room.vipUid]?.name ?? "Host" : "TV"}
              </span>{" "}
              to continue...
            </p>
          )}
        </div>
      )}
    </section>
  );
}
