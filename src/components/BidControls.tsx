import { useEffect, useState } from "react";
import { Compass, Minus, Plus } from "lucide-react";
import {
  FACE_NAMES,
  FACE_SINGULAR,
  getDefaultNextBid,
  getMinQuantityForFace,
  isValidBid,
} from "../game/rules";
import type { Bid, ChallengeType, DieFace } from "../types/game";
import { DieSvg } from "./DieSvg";
import { SkullCutlassIcon } from "./PirateUi";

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
    <div className="space-y-1.5">
      {/* Bone Die Face Selector Row */}
      <div className="grid grid-cols-6 gap-1">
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
              className={`relative flex flex-col items-center justify-center rounded-xl border py-1 transition ${
                active
                  ? "border-amber-400 bg-amber-500/15 ring-2 ring-sky-400/50 shadow-[0_0_12px_rgba(45,212,191,0.3)]"
                  : disabled
                    ? "border-white/5 bg-white/[0.02] opacity-30 cursor-not-allowed"
                    : "border-[#25332e] bg-studio-elevated hover:border-amber-400/40"
              }`}
            >
              <DieSvg
                value={face}
                size="xs"
                wildOneAccent={wildOnes && face === 1}
              />
              <span className="mt-0.5 font-mono text-[10px] leading-none text-slate-300">
                {disabled ? "—" : `≥${faceMin}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Quantity Stepper + Primary Bid Button */}
      <div className="flex items-stretch gap-1.5">
        <div className="inline-flex items-center rounded-xl border border-[#2b3a35] bg-studio-elevated p-0.5 shrink-0">
          <button
            type="button"
            disabled={busy || clampedQty <= minQty || !canBidCurrent}
            onClick={() => setQuantity(Math.max(minQty, clampedQty - 1))}
            className="flex h-10 w-9 items-center justify-center rounded-lg text-parchment hover:bg-white/10 disabled:opacity-30 active:scale-95 transition"
            aria-label="Decrease quantity"
          >
            <Minus className="w-4 h-4" />
          </button>
          <span className="w-8 text-center font-mono text-lg font-bold text-amber-300">
            {canBidCurrent ? clampedQty : "—"}
          </span>
          <button
            type="button"
            disabled={busy || clampedQty >= totalDiceInPlay || !canBidCurrent}
            onClick={() => setQuantity(Math.min(totalDiceInPlay, clampedQty + 1))}
            className="flex h-10 w-9 items-center justify-center rounded-lg text-parchment hover:bg-white/10 disabled:opacity-30 active:scale-95 transition"
            aria-label="Increase quantity"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={busy || !canBidCurrent}
          onClick={() => onPlaceBid(clampedQty, selectedFace)}
          className="gold-button flex-1 rounded-xl px-3 py-2.5 font-display text-sm font-bold disabled:opacity-35 disabled:shadow-none active:scale-[0.985] transition"
        >
          {canBidCurrent ? `Bid ${clampedQty}× ${faceLabel}` : "Max Bid Reached"}
        </button>
      </div>

      {/* Challenge Action Row (Call Liar! is explicitly disabled on the very first turn of a round) */}
      <div className={`grid gap-1.5 ${allowSpotOn ? "grid-cols-2" : "grid-cols-1"}`}>
        <button
          type="button"
          disabled={busy || !currentBid}
          onClick={() => onChallenge("liar")}
          className="liar-banner inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 font-pirate text-lg leading-none tracking-wider disabled:cursor-not-allowed active:scale-[0.985] transition"
          title={!currentBid ? "Cannot call Liar on the first turn of a round" : undefined}
        >
          <SkullCutlassIcon className="w-4 h-4 shrink-0" />
          CALL LIAR!
        </button>

        {allowSpotOn && (
          <button
            type="button"
            disabled={busy || !currentBid}
            onClick={() => onChallenge("spot_on")}
            className="spot-banner inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 font-pirate text-lg leading-none tracking-wider disabled:opacity-35 disabled:cursor-not-allowed active:scale-[0.985] transition"
            title={!currentBid ? "Cannot call Spot On before the first bid" : undefined}
          >
            <Compass className="w-4 h-4 text-sky-300 shrink-0" />
            SPOT ON!
          </button>
        )}
      </div>
    </div>
  );
}
