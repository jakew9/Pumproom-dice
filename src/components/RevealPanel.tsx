import { ArrowRight, Flame, ShieldAlert, Sparkles } from "lucide-react";
import {
  formatBidText,
  getActiveUids,
  isDieMatchingBid,
  isRoomController,
  resolveChallenge,
} from "../game/rules";
import {
  formatRevealVerdict,
  pirateOutcomeHeadline,
  pirateSubtext,
} from "../theme/pirateVoice";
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
  const bidderName = room.players[challenge.bidderUid]?.name ?? "Wagerer";

  const canAdvance =
    isRoomController(room, uid) || uid === challenge.challengerUid;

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
    <section className="driftwood-card rounded-2xl p-4 space-y-4">
      {/* Challenge Headline */}
      <div
        className={`rounded-xl border p-4 text-center ${
          !outcome
            ? "border-[#2a3833] bg-studio-elevated"
            : outcome.type === "spot_on" && outcome.challengerWon
              ? "border-sky-400/55 bg-sky-500/15 shadow-[0_0_24px_rgba(45,212,191,0.25)]"
              : outcome.challengerWon
                ? "border-emerald-400/50 bg-emerald-500/15 shadow-[0_0_22px_rgba(45,212,191,0.2)]"
                : "border-red-500/55 bg-[#450a18]/75 shadow-danger"
        }`}
      >
        <p className="font-mono text-[11px] uppercase tracking-widest text-parchment/85">
          {challengerName} cried{" "}
          {challenge.type === "liar" ? "LIAR!" : "SPOT ON!"} on {bidderName}&apos;s{" "}
          <span className="text-amber-300 font-bold">
            {formatBidText(challenge.bid)}
          </span>
        </p>

        {outcome ? (
          <>
            <div className="mt-2 flex items-center justify-center gap-2">
              {outcome.type === "spot_on" && outcome.challengerWon ? (
                <Sparkles className="w-6 h-6 text-sky-300" />
              ) : outcome.challengerWon ? (
                <Flame className="w-6 h-6 text-emerald-300" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-red-400" />
              )}
              <h2 className="font-pirate text-3xl text-white">
                {formatRevealVerdict(room, outcome)}
              </h2>
            </div>

            <p className="mt-1 font-mono text-[11px] uppercase tracking-widest text-amber-300/90">
              {pirateOutcomeHeadline(outcome.headline)}
            </p>

            <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-black/40 border border-white/10 px-3 py-1 font-mono text-xs text-parchment">
              <span>
                Bones on deck:{" "}
                <strong className="text-amber-300">{outcome.actualCount}</strong>
              </span>
              {outcome.wildsCounted > 0 && (
                <span className="text-sky-300">
                  (incl. {outcome.wildsCounted} cursed 1{outcome.wildsCounted > 1 ? "s" : ""})
                </span>
              )}
            </div>

            <p className="mt-2 text-sm text-parchment/90">
              {pirateSubtext(outcome.detail)}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-400">Liftin&apos; all cups...</p>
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
                  ? "border-red-500/50 bg-[#3a0712]/60"
                  : isGainer
                    ? "border-sky-400/50 bg-sky-500/15"
                    : "border-[#25332e] bg-studio-elevated"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-parchment">
                    {player?.name}
                    {playerUid === uid && (
                      <span className="ml-1 text-xs text-amber-400">(Ye)</span>
                    )}
                  </span>
                  {playerUid === challenge.bidderUid && (
                    <span className="rounded bg-amber-500/20 border border-amber-500/30 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                      WAGERER
                    </span>
                  )}
                  {playerUid === challenge.challengerUid && (
                    <span className="rounded bg-red-500/20 border border-red-500/30 px-1.5 py-0.5 font-mono text-[10px] text-red-200">
                      ACCUSER
                    </span>
                  )}
                </div>

                {isLoser && (
                  <span className="font-mono text-xs font-bold text-red-400">
                    -1 BONE
                  </span>
                )}
                {isGainer && (
                  <span className="font-mono text-xs font-bold text-sky-300">
                    +1 BONE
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
                  <span className="text-xs text-slate-500">Liftin&apos; cup...</span>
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
              className="gold-button w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 font-display text-base font-bold disabled:opacity-40 active:scale-[0.985] transition"
            >
              {willEndMatch ? "Claim the Cursed Gold" : "Hoist Next Round"}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <p className="text-center text-xs text-slate-400 py-1">
              Awaitin&apos;{" "}
              <span className="text-amber-400 font-medium">
                {room.vipUid ? room.players[room.vipUid]?.name ?? "Captain" : "TV Host"}
              </span>{" "}
              or{" "}
              <span className="text-parchment font-medium">{challengerName}</span> to
              press on...
            </p>
          )}
        </div>
      )}
    </section>
  );
}
