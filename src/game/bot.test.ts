import { describe, expect, it } from "vitest";
import { decideBotMove } from "./bot";
import { getTotalDiceInPlay, isValidBid } from "./rules";
import { isBotDriver } from "../services/firebaseRoomService";
import type { PlayerHand, Room } from "../types/game";

function makeBotRoom(overrides: Partial<Room> = {}): Room {
  return {
    roomCode: "SOLO",
    status: "playing",
    hostId: "human1",
    tvHostUid: null,
    vipUid: "human1",
    createdAt: 1000,
    updatedAt: 1000,
    settings: {
      startingDice: 5,
      wildOnes: true,
      allowSpotOn: true,
    },
    players: {
      human1: {
        uid: "human1",
        name: "Jake",
        diceCount: 5,
        score: 0,
        isConnected: true,
        joinedAt: 1000,
        rolledRound: 1,
      },
      bot1: {
        uid: "bot1",
        name: "Slick Sal",
        diceCount: 5,
        score: 0,
        isConnected: true,
        isBot: true,
        joinedAt: 1001,
        rolledRound: 1,
      },
    },
    turnOrder: ["human1", "bot1"],
    currentTurnUid: "bot1",
    roundNumber: 1,
    roundPhase: "bidding",
    currentBid: null,
    bidHistory: [],
    challenge: null,
    revealedHands: {},
    stagePrompt: {
      headline: "SLICK SAL'S TURN",
      subtext: "Round 1",
      tone: "hype",
    },
    winnerUid: null,
    lastActionText: "",
    ...overrides,
  };
}

describe("Computer player logic", () => {
  it("always makes a legal opening bid when no bid is on the table", () => {
    const room = makeBotRoom({ currentBid: null });
    const hand: PlayerHand = {
      uid: "bot1",
      roundNumber: 1,
      dice: [1, 4, 4, 5, 6],
      rolledAt: 1000,
    };
    const totalDice = getTotalDiceInPlay(room.players);

    for (let i = 0; i < 20; i++) {
      const move = decideBotMove(room, hand);
      expect(move.action).toBe("bid");
      if (move.action === "bid") {
        expect(isValidBid(move, null, totalDice, room.settings.wildOnes)).toBe(true);
      }
    }
  });

  it("always returns either a legal raised bid or a valid challenge", () => {
    const room = makeBotRoom({
      currentBid: { quantity: 4, face: 4, bidderUid: "human1", timestamp: 1100 },
    });
    const hand: PlayerHand = {
      uid: "bot1",
      roundNumber: 1,
      dice: [2, 3, 4, 5, 6],
      rolledAt: 1000,
    };
    const totalDice = getTotalDiceInPlay(room.players);

    for (let i = 0; i < 30; i++) {
      const move = decideBotMove(room, hand);
      if (move.action === "bid") {
        expect(
          isValidBid(move, room.currentBid, totalDice, room.settings.wildOnes),
        ).toBe(true);
      } else {
        expect(["liar", "spot_on"]).toContain(move.action);
      }
    }
  });

  it("calls LIAR when the table maximum bid is reached", () => {
    const room = makeBotRoom({
      currentBid: { quantity: 10, face: 6, bidderUid: "human1", timestamp: 1100 },
    });
    const hand: PlayerHand = {
      uid: "bot1",
      roundNumber: 1,
      dice: [2, 2, 3, 4, 5],
      rolledAt: 1000,
    };
    expect(decideBotMove(room, hand)).toEqual({ action: "liar" });
  });

  it("selects a single deterministic bot driver (TV host first, otherwise host/VIP)", () => {
    const tvRoom = makeBotRoom({ hostId: "tv1", tvHostUid: "tv1", vipUid: "human1" });
    expect(isBotDriver(tvRoom, "tv1")).toBe(true);
    expect(isBotDriver(tvRoom, "human1")).toBe(false);

    const phoneRoom = makeBotRoom({ hostId: "human1", tvHostUid: null, vipUid: "human1" });
    expect(isBotDriver(phoneRoom, "human1")).toBe(true);
    expect(isBotDriver(phoneRoom, "human2")).toBe(false);
  });
});
