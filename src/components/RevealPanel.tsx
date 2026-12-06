import { ArrowRight, Flame, ShieldAlert, Sparkles } from "lucide-react";
import {
  formatBidText,
  getActiveUids,
  isDieMatchingBid,
  isRoomController,
  resolveChallenge,
} from "../game/rules";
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

  const challengerName = room.players[challenge.challengerUid]?.name ?? "Player";
  const bidderName = room.players[challenge.bidderUid]?.name ?? "Bidder";

  const canAdvance =
    isRoomController(room, uid) ||
    uid === challenge.challengerUid ||
    Boolean(room.players[challenge.challengerUid]?.isBot);

  // Check if this advance will finish the match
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
    <section className="rounded-2xl border border-white/15 bg-studio-card p-4 shadow-studio space-y-4">
      {/* Challenge Headline */}
      <div
        className={`rounded-xl border p-4 text-center ${
          !outcome
            ? "border-white/10 bg-studio-elevated"
            : outcome.type === "spot_on" && outcome.challengerWon
              ? "border-sky-400/50 bg-sky-500/15"
              : outcome.challengerWon
                ? "border-emerald-400/45 bg-emerald-500/15"
                : "border-red-400/45 bg-red-500/15"
        }`}
      >
        <p className="font-mono text-[11px] uppercase tracking-widest text-slate-300">
          {challengerName} called{" "}
          {challenge.type === "liar" ? "LIAR" : "SPOT ON"} on {bidderName}&apos;s{" "}
          <span className="text-amber-300 font-bold">
            {formatBidText(challenge.bid)}
          </span>
        </p>

        {outcome ? (
          <>
            <div className="mt-2 flex items-center justify-center gap-2">
              {outcome.type === "spot_on" && outcome.challengerWon ? (
                <Sparkles className="w-6 h-6 text-sky-400" />
              ) : outcome.challengerWon ? (
                <Flame className="w-6 h-6 text-emerald-400" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-red-400" />
              )}
              <h2 className="font-display text-2xl font-bold text-white">
                {outcome.headline}
              </h2>
            </div>

            <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-black/30 px-3 py-1 font-mono text-xs text-slate-200">
              <span>
                Actual count:{" "}
                <strong className="text-amber-300">{outcome.actualCount}</strong>
              </span>
              {outcome.wildsCounted > 0 && (
                <span className="text-sky-300">
                  (incl. {outcome.wildsCounted} wild 1{outcome.wildsCounted > 1 ? "s" : ""})
                </span>
              )}
            </div>

            <p className="mt-2 text-sm text-slate-200">{outcome.detail}</p>
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-400">Lifting all cups...</p>
        )}
      </div>

      {/* Revealed Cups Grid */}
      <div className="space-y-2.5">
        {activeUids.map((playerUid, playerIdx) => {
          const player = room.players[playerUid];
          const hand = hands[playerUid];
          const isLoser = outcome?.loserUids.includes(playerUid);
          const isGainer = outcome?.gainerUid === playerUid;

          return (
            <div
              key={playerUid}
              className={`rounded-xl border p-3 ${
                isLoser
                  ? "border-red-500/40 bg-red-500/10"
                  : isGainer
                    ? "border-sky-400/40 bg-sky-500/10"
                    : "border-white/5 bg-studio-elevated"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white">
                    {player?.name}
                    {playerUid === uid && (
                      <span className="ml-1 text-xs text-amber-400">(You)</span>
                    )}
                  </span>
                  {playerUid === challenge.bidderUid && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                      BIDDER
                    </span>
                  )}
                  {playerUid === challenge.challengerUid && (
                    <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px] text-red-300">
                      CALLER
                    </span>
                  )}
                </div>

                {isLoser && (
                  <span className="font-mono text-xs font-bold text-red-400">
                    -1 DIE
                  </span>
                )}
                {isGainer && (
                  <span className="font-mono text-xs font-bold text-sky-300">
                    +1 DIE
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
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
                        delayMs={(playerIdx * 3 + dieIdx) * 45}
                      />
                    );
                  })
                ) : (
                  <span className="text-xs text-slate-500">Revealing...</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Advance Button */}
      {outcome && (
        <div>
          {canAdvance ? (
            <button
              type="button"
              disabled={busy}
              onClick={onAdvance}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 font-display text-base font-bold text-slate-950 shadow-glow hover:bg-amber-400 disabled:opacity-40 active:scale-[0.985] transition"
            >
              {willEndMatch ? "Crown Winner" : "Start Next Round"}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <p className="text-center text-xs text-slate-400 py-1">
              Waiting for{" "}
              <span className="text-amber-400 font-medium">
                {room.vipUid ? room.players[room.vipUid]?.name ?? "VIP Host" : "TV Host"}
              </span>{" "}
              or{" "}
              <span className="text-white font-medium">{challengerName}</span> to
              continue...
            </p>
          )}
        </div>
      )}
    </section>
  );
}
