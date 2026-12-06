import type { DieFace, PlayerHand, Room } from "../types/game";
import {
  getDefaultNextBid,
  getMinQuantityForFace,
  getTotalDiceInPlay,
  isDieMatchingBid,
  isValidBid,
} from "./rules";

export type BotDecision =
  | { action: "bid"; quantity: number; face: DieFace }
  | { action: "liar" }
  | { action: "spot_on" };

export const BOT_NAMES = [
  "Slick Sal",
  "Vegas Vic",
  "Bluff Betty",
  "Dicey Dan",
  "Lucky Lou",
  "Ace Avery",
  "Shaky Sam",
];

/**
 * Simple probabilistic + slightly bluff-capable Liar's Dice bot for Local Demo Mode.
 */
export function decideBotMove(room: Room, botHand: PlayerHand): BotDecision {
  const totalDice = getTotalDiceInPlay(room.players);
  const unknownDice = Math.max(0, totalDice - botHand.dice.length);
  const { wildOnes, allowSpotOn } = room.settings;
  const currentBid = room.currentBid;

  const countOwnForFace = (face: DieFace): number =>
    botHand.dice.filter((d) => isDieMatchingBid(d, face, wildOnes) !== "none").length;

  const expectedForFace = (face: DieFace): number => {
    const p = wildOnes && face !== 1 ? 1 / 3 : 1 / 6;
    return countOwnForFace(face) + unknownDice * p;
  };

  // Opening bid of the round
  if (!currentBid) {
    let bestFace: DieFace = 2;
    let bestCount = -1;
    const candidateFaces: DieFace[] = wildOnes ? [2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
    for (const face of candidateFaces) {
      const own = countOwnForFace(face);
      if (own > bestCount) {
        bestCount = own;
        bestFace = face;
      }
    }
    const expected = expectedForFace(bestFace);
    const openerQty = Math.max(
      1,
      Math.min(totalDice, Math.round(expected - 0.35 + (Math.random() < 0.25 ? 1 : 0))),
    );
    return { action: "bid", quantity: openerQty, face: bestFace };
  }

  const expectedCurrent = expectedForFace(currentBid.face);
  const overbidMargin = currentBid.quantity - expectedCurrent;

  // Consider Spot On if enabled and bid is right on expectation with a small roll of courage
  if (
    allowSpotOn &&
    Math.abs(overbidMargin) < 0.35 &&
    currentBid.quantity >= 3 &&
    Math.random() < 0.14
  ) {
    return { action: "spot_on" };
  }

  // Call LIAR if the current bid looks stretched beyond probabilistic expectation
  const liarThreshold = 1.25 + (Math.random() * 0.7 - 0.25);
  if (overbidMargin > liarThreshold || currentBid.quantity >= totalDice) {
    return { action: "liar" };
  }

  // Otherwise evaluate legal raises and pick the strongest-supported one (with occasional bluff)
  const faces: DieFace[] = [2, 3, 4, 5, 6, 1];
  let bestRaise: { quantity: number; face: DieFace; margin: number } | null = null;

  for (const face of faces) {
    const minQty = getMinQuantityForFace(face, currentBid, wildOnes);
    if (!isValidBid({ quantity: minQty, face }, currentBid, totalDice, wildOnes)) {
      continue;
    }
    const margin = expectedForFace(face) - minQty;
    if (!bestRaise || margin > bestRaise.margin) {
      bestRaise = { quantity: minQty, face, margin };
    }
  }

  if (!bestRaise) {
    return { action: "liar" };
  }

  // If even our best raise is super risky, call LIAR most of the time (unless bluffing!)
  if (bestRaise.margin < -1.35 && Math.random() > 0.22) {
    return { action: "liar" };
  }

  if (isValidBid(bestRaise, currentBid, totalDice, wildOnes)) {
    return { action: "bid", quantity: bestRaise.quantity, face: bestRaise.face };
  }

  const fallback = getDefaultNextBid(currentBid, totalDice, wildOnes);
  if (fallback) {
    return { action: "bid", quantity: fallback.quantity, face: fallback.face };
  }
  return { action: "liar" };
}
