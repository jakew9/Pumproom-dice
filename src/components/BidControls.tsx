import { useEffect, useState } from "react";
import { AlertTriangle, Minus, Plus, Target } from "lucide-react";
import {
  FACE_NAMES,
  FACE_SINGULAR,
  formatBidText,
  getDefaultNextBid,
  getMinQuantityForFace,
  isValidBid,
} from "../game/rules";
import type { Bid, ChallengeType, DieFace } from "../types/game";
import { DieSvg } from "./DieSvg";

interface BidControlsProps {
  currentBid: Bid | null;
  totalDiceInPlay: number;
  wildOnes: boolean;
  allowSpotOn: boolean;
  onPlaceBid: (quantity: number, face: DieFace) => Promise<void>;
  onChallenge: (type: ChallengeType) => Promise<void>;
  busy: boolean;
}

const FACES: DieFace[] = [1, 2, 3, 4, 5, 6];

export function BidControls({
  currentBid,
  totalDiceInPlay,
  wildOnes,
  allowSpotOn,
  onPlaceBid,
  onChallenge,
  busy,
}: BidControlsProps) {
  const defaultNext = getDefaultNextBid(currentBid, totalDiceInPlay, wildOnes);
  const [selectedFace, setSelectedFace] = useState<DieFace>(
    defaultNext?.face ?? 2,
  );
  const [quantity, setQuantity] = useState<number>(defaultNext?.quantity ?? 1);

  // Sync to a legal default whenever the table bid updates
  useEffect(() => {
    const next = getDefaultNextBid(currentBid, totalDiceInPlay, wildOnes);
    if (next) {
      setSelectedFace(next.face);
      setQuantity(next.quantity);
    }
  }, [currentBid?.quantity, currentBid?.face, currentBid?.timestamp, totalDiceInPlay, wildOnes]);

  const minQty = getMinQuantityForFace(selectedFace, currentBid, wildOnes);
  const clampedQty = Math.min(totalDiceInPlay, Math.max(minQty, quantity));
  const canBidCurrent =
    defaultNext !== null &&
    isValidBid({ quantity: clampedQty, face: selectedFace }, currentBid, totalDiceInPlay, wildOnes);

  const handleSelectFace = (face: DieFace) => {
    const faceMin = getMinQuantityForFace(face, currentBid, wildOnes);
    if (faceMin > totalDiceInPlay) return;
    setSelectedFace(face);
    // Snap smoothly so player doesn't fight invalid quantities
    if (face === 1 && wildOnes && currentBid && currentBid.face !== 1) {
      setQuantity(faceMin);
    } else if (selectedFace === 1 && face !== 1 && wildOnes) {
      setQuantity(faceMin);
    } else {
      setQuantity((prev) => Math.min(totalDiceInPlay, Math.max(faceMin, prev)));
    }
  };

  const faceLabel =
    clampedQty === 1 ? FACE_SINGULAR[selectedFace] : FACE_NAMES[selectedFace];

  return (
    <div className="space-y-2.5">
      {/* Crisp 1-Line Turn Prompt */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
        <p className="text-xs font-semibold text-amber-100 truncate">
          {currentBid
            ? `Your turn — beat ${formatBidText(currentBid)} or call Liar!`
            : "Your turn — set the opening bid!"}
        </p>
        {wildOnes && (
          <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300">
            ★ 1s WILD
          </span>
        )}
      </div>

      {/* Face Selector Row */}
      <div>
        <div className="grid grid-cols-6 gap-1.5">
          {FACES.map((face) => {
            const faceMin = getMinQuantityForFace(face, currentBid, wildOnes);
            const disabled = faceMin > totalDiceInPlay;
            const active = selectedFace === face && !disabled;
            return (
              <button
                key={face}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectFace(face)}
                className={`relative flex flex-col items-center justify-center rounded-xl border py-1.5 transition ${
                  active
                    ? "border-amber-400 bg-amber-500/20 ring-2 ring-amber-400/30"
                    : disabled
                      ? "border-white/5 bg-white/[0.02] opacity-30 cursor-not-allowed"
                      : "border-white/10 bg-studio-elevated hover:border-white/25"
                }`}
              >
                <DieSvg
                  value={face}
                  size="xs"
                  wildOneAccent={wildOnes && face === 1}
                />
                <span className="mt-1 font-mono text-[10px] text-slate-400">
                  {disabled ? "—" : `≥${faceMin}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quantity Stepper + Primary Bid Button */}
      <div className="flex items-stretch gap-2">
        <div className="inline-flex items-center rounded-xl border border-white/15 bg-studio-elevated p-1 shrink-0">
          <button
            type="button"
            disabled={busy || clampedQty <= minQty || !canBidCurrent}
            onClick={() => setQuantity(Math.max(minQty, clampedQty - 1))}
            className="flex h-11 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10 disabled:opacity-30 active:scale-95 transition"
            aria-label="Decrease quantity"
          >
            <Minus className="w-4 h-4" />
          </button>
          <span className="w-9 text-center font-mono text-xl font-bold text-white">
            {canBidCurrent ? clampedQty : "—"}
          </span>
          <button
            type="button"
            disabled={busy || clampedQty >= totalDiceInPlay || !canBidCurrent}
            onClick={() => setQuantity(Math.min(totalDiceInPlay, clampedQty + 1))}
            className="flex h-11 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10 disabled:opacity-30 active:scale-95 transition"
            aria-label="Increase quantity"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={busy || !canBidCurrent}
          onClick={() => onPlaceBid(clampedQty, selectedFace)}
          className="flex-1 rounded-xl bg-amber-500 px-4 py-3 font-display text-base font-bold text-slate-950 shadow-glow hover:bg-amber-400 disabled:opacity-35 disabled:shadow-none active:scale-[0.985] transition"
        >
          {canBidCurrent ? `Place Bid: ${clampedQty}× ${faceLabel}` : "Max Bid Reached"}
        </button>
      </div>

      {/* Challenge Action Row (Call Liar! is explicitly disabled on the very first turn of a round) */}
      <div className={`grid gap-2 ${allowSpotOn ? "grid-cols-2" : "grid-cols-1"}`}>
        <button
          type="button"
          disabled={busy || !currentBid}
          onClick={() => onChallenge("liar")}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/20 py-3.5 px-4 font-display text-sm font-bold text-red-200 shadow-danger hover:bg-red-500/30 disabled:opacity-35 disabled:shadow-none disabled:cursor-not-allowed active:scale-[0.985] transition"
          title={!currentBid ? "Cannot call Liar on the first turn of a round" : undefined}
        >
          <AlertTriangle className="w-4 h-4 text-red-400" />
          Call Liar!
        </button>

        {allowSpotOn && (
          <button
            type="button"
            disabled={busy || !currentBid}
            onClick={() => onChallenge("spot_on")}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 py-3.5 px-4 font-display text-sm font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-35 disabled:cursor-not-allowed active:scale-[0.985] transition"
            title={!currentBid ? "Cannot call Spot On before the first bid" : undefined}
          >
            <Target className="w-4 h-4 text-sky-400" />
            Spot On!
          </button>
        )}
      </div>
    </div>
  );
}
