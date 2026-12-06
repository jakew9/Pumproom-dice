import { describe, expect, it } from "vitest";
import {
  buildBiddingPrompt,
  buildChallengePrompt,
  buildLobbyPrompt,
  buildOutcomeStagePrompt,
  buildRollingPrompt,
  buildWinnerPrompt,
  countMatchingDice,
  generateRoomCode,
  getDefaultNextBid,
  getFirstHumanUid,
  getMinQuantityForFace,
  getNextActiveUid,
  isRoomController,
  isValidBid,
  resolveChallenge,
  rollDice,
} from "./rules";
import type { PlayerHand, Room } from "../types/game";

function makeBaseRoom(overrides: Partial<Room> = {}): Room {
  return {
    roomCode: "PUMP",
    status: "playing",
    hostId: "tv1",
    tvHostUid: "tv1",
    vipUid: "p1",
    createdAt: 1000,
    updatedAt: 1000,
    settings: {
      startingDice: 5,
      wildOnes: true,
      allowSpotOn: true,
    },
    players: {
      p1: {
        uid: "p1",
        name: "Alex",
        diceCount: 5,
        score: 0,
        isConnected: true,
        joinedAt: 1000,
        rolledRound: 1,
      },
      p2: {
        uid: "p2",
        name: "Maya",
        diceCount: 5,
        score: 0,
        isConnected: true,
        joinedAt: 1001,
        rolledRound: 1,
      },
      p3: {
        uid: "p3",
        name: "Sam",
        diceCount: 3,
        score: 0,
        isConnected: true,
        joinedAt: 1002,
        rolledRound: 1,
      },
    },
    turnOrder: ["p1", "p2", "p3"],
    currentTurnUid: "p2",
    roundNumber: 1,
    roundPhase: "bidding",
    currentBid: null,
    bidHistory: [],
    challenge: null,
    revealedHands: {},
    stagePrompt: {
      headline: "MAYA'S TURN — OPEN THE BIDDING!",
      subtext: "Round 1",
      tone: "hype",
    },
    winnerUid: null,
    lastActionText: "",
    ...overrides,
  };
}

describe("Liar's Dice rules", () => {
  it("generates valid 4-letter uppercase room codes", () => {
    for (let i = 0; i < 20; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(/^[A-Z]{4}$/);
      expect(code).not.toMatch(/[IO]/);
    }
  });

  it("rolls sorted dice in [1..6]", () => {
    const dice = rollDice(5);
    expect(dice).toHaveLength(5);
    for (let i = 0; i < dice.length; i++) {
      expect(dice[i]).toBeGreaterThanOrEqual(1);
      expect(dice[i]).toBeLessThanOrEqual(6);
      if (i > 0) expect(dice[i]).toBeGreaterThanOrEqual(dice[i - 1]);
    }
  });

  it("enforces non-wild bid progression and rejects invalid quantities/faces", () => {
    const prev = { quantity: 4, face: 3 as const };
    expect(isValidBid({ quantity: 4, face: 4 }, prev, 15, false)).toBe(true);
    expect(isValidBid({ quantity: 4, face: 3 }, prev, 15, false)).toBe(false);
    expect(isValidBid({ quantity: 4, face: 2 }, prev, 15, false)).toBe(false);
    expect(isValidBid({ quantity: 5, face: 1 }, prev, 15, false)).toBe(true);
    expect(isValidBid({ quantity: 16, face: 6 }, prev, 15, false)).toBe(false);
    expect(isValidBid({ quantity: 0, face: 6 }, null, 15, false)).toBe(false);
    expect(isValidBid({ quantity: 2.5, face: 4 }, null, 15, false)).toBe(false);
  });

  it("enforces classic Perudo Wild 1s halving & doubling rules", () => {
    // Switching from 5x Fours to Ones requires ceil(5/2) = 3 Ones
    const prevFour = { quantity: 5, face: 4 as const };
    expect(getMinQuantityForFace(1, prevFour, true)).toBe(3);
    expect(isValidBid({ quantity: 2, face: 1 }, prevFour, 15, true)).toBe(false);
    expect(isValidBid({ quantity: 3, face: 1 }, prevFour, 15, true)).toBe(true);

    // Switching from even quantity (4x Sixes) to Ones requires ceil(4/2) = 2 Ones
    const prevEven = { quantity: 4, face: 6 as const };
    expect(getMinQuantityForFace(1, prevEven, true)).toBe(2);
    expect(isValidBid({ quantity: 2, face: 1 }, prevEven, 15, true)).toBe(true);

    // Switching from 3x Ones back to non-1s requires 3*2 + 1 = 7
    const prevOne = { quantity: 3, face: 1 as const };
    expect(getMinQuantityForFace(2, prevOne, true)).toBe(7);
    expect(getMinQuantityForFace(6, prevOne, true)).toBe(7);
    expect(getMinQuantityForFace(1, prevOne, true)).toBe(4);
    expect(isValidBid({ quantity: 6, face: 6 }, prevOne, 15, true)).toBe(false);
    expect(isValidBid({ quantity: 7, face: 2 }, prevOne, 15, true)).toBe(true);
  });

  it("counts matching dice with and without wild 1s across active players only", () => {
    const hands: Record<string, PlayerHand> = {
      p1: { uid: "p1", roundNumber: 1, dice: [1, 1, 4, 5, 6], rolledAt: 1 },
      p2: { uid: "p2", roundNumber: 1, dice: [2, 4, 4, 3, 6], rolledAt: 1 },
      p3: { uid: "p3", roundNumber: 1, dice: [1, 4, 4], rolledAt: 1 },
    };

    // Only counting p1 and p2 (p3 excluded): two 1s + three 4s = 5
    expect(countMatchingDice(hands, ["p1", "p2"], 4, true)).toEqual({
      total: 5,
      wildsCounted: 2,
    });

    // Counting all three with wild 1s: three 1s + five 4s = 8
    expect(countMatchingDice(hands, ["p1", "p2", "p3"], 4, true)).toEqual({
      total: 8,
      wildsCounted: 3,
    });

    // Bidding on 4s without wild 1s: only three 4s between p1 & p2
    expect(countMatchingDice(hands, ["p1", "p2"], 4, false)).toEqual({
      total: 3,
      wildsCounted: 0,
    });

    // Bidding on 1s with wild 1s: only actual 1s count (no wildsCounted)
    expect(countMatchingDice(hands, ["p1", "p2"], 1, true)).toEqual({
      total: 2,
      wildsCounted: 0,
    });
  });

  it("resolves LIAR challenge correctly when bluff is caught vs when bid holds", () => {
    const hands: Record<string, PlayerHand> = {
      p1: { uid: "p1", roundNumber: 1, dice: [1, 2, 3, 4, 5], rolledAt: 1 },
      p2: { uid: "p2", roundNumber: 1, dice: [2, 2, 4, 5, 6], rolledAt: 1 },
      p3: { uid: "p3", roundNumber: 1, dice: [3, 5, 6], rolledAt: 1 },
    };
    // Total 4s with wild 1s: one 1 + two 4s = 3

    // Bid 5x 4s -> challenger p2 calls LIAR -> Bluff caught! p1 loses a die
    const roomBluff = makeBaseRoom({
      roundPhase: "reveal",
      revealedHands: hands,
      challenge: {
        type: "liar",
        challengerUid: "p2",
        bidderUid: "p1",
        bid: { quantity: 5, face: 4 },
        createdAt: 2000,
      },
    });
    const outcomeBluff = resolveChallenge(roomBluff, hands);
    expect(outcomeBluff?.challengerWon).toBe(true);
    expect(outcomeBluff?.actualCount).toBe(3);
    expect(outcomeBluff?.wildsCounted).toBe(1);
    expect(outcomeBluff?.loserUids).toEqual(["p1"]);
    expect(outcomeBluff?.nextStarterUid).toBe("p1");

    // Bid 3x 4s -> challenger p2 calls LIAR -> Bid was good! p2 loses a die
    const roomGood = makeBaseRoom({
      roundPhase: "reveal",
      revealedHands: hands,
      challenge: {
        type: "liar",
        challengerUid: "p2",
        bidderUid: "p1",
        bid: { quantity: 3, face: 4 },
        createdAt: 2000,
      },
    });
    const outcomeGood = resolveChallenge(roomGood, hands);
    expect(outcomeGood?.challengerWon).toBe(false);
    expect(outcomeGood?.loserUids).toEqual(["p2"]);
  });

  it("advances nextStarterUid past an eliminated loser on LIAR reveal", () => {
    const hands: Record<string, PlayerHand> = {
      p1: { uid: "p1", roundNumber: 1, dice: [2, 2, 3, 4, 5], rolledAt: 1 },
      p2: { uid: "p2", roundNumber: 1, dice: [2, 3, 4, 5, 6], rolledAt: 1 },
      p3: { uid: "p3", roundNumber: 1, dice: [6], rolledAt: 1 },
    };
    const room = makeBaseRoom({
      roundPhase: "reveal",
      players: {
        ...makeBaseRoom().players,
        p3: {
          uid: "p3",
          name: "Sam",
          diceCount: 1,
          score: 0,
          isConnected: true,
          joinedAt: 1002,
          rolledRound: 1,
        },
      },
      challenge: {
        type: "liar",
        challengerUid: "p1",
        bidderUid: "p3",
        bid: { quantity: 4, face: 6 },
        createdAt: 2000,
      },
    });
    const outcome = resolveChallenge(room, hands);
    expect(outcome?.loserUids).toEqual(["p3"]);
    // p3 drops from 1 -> 0 dice, so starter advances to p1
    expect(outcome?.nextStarterUid).toBe("p1");
  });

  it("resolves SPOT ON accurately for gaining a die, max-dice penalty, and misses", () => {
    const hands: Record<string, PlayerHand> = {
      p1: { uid: "p1", roundNumber: 1, dice: [1, 2, 3, 4, 5], rolledAt: 1 },
      p2: { uid: "p2", roundNumber: 1, dice: [2, 2, 4, 5, 6], rolledAt: 1 },
      p3: { uid: "p3", roundNumber: 1, dice: [3, 5, 6], rolledAt: 1 },
    };
    // Exact count of 4s (with wild 1s) = 3

    // p3 only has 3 dice (<5), calls Spot On -> wins +1 die!
    const roomGain = makeBaseRoom({
      roundPhase: "reveal",
      challenge: {
        type: "spot_on",
        challengerUid: "p3",
        bidderUid: "p2",
        bid: { quantity: 3, face: 4 },
        createdAt: 2000,
      },
    });
    const outcomeGain = resolveChallenge(roomGain, hands);
    expect(outcomeGain?.challengerWon).toBe(true);
    expect(outcomeGain?.gainerUid).toBe("p3");
    expect(outcomeGain?.loserUids).toEqual([]);

    // p2 already has 5 dice (=max), calls Spot On -> everyone else loses 1 die!
    const roomMax = makeBaseRoom({
      roundPhase: "reveal",
      challenge: {
        type: "spot_on",
        challengerUid: "p2",
        bidderUid: "p1",
        bid: { quantity: 3, face: 4 },
        createdAt: 2000,
      },
    });
    const outcomeMax = resolveChallenge(roomMax, hands);
    expect(outcomeMax?.challengerWon).toBe(true);
    expect(outcomeMax?.gainerUid).toBeNull();
    expect(outcomeMax?.loserUids).toEqual(["p1", "p3"]);

    // Missed Spot On -> challenger loses 1 die
    const roomMiss = makeBaseRoom({
      roundPhase: "reveal",
      challenge: {
        type: "spot_on",
        challengerUid: "p3",
        bidderUid: "p2",
        bid: { quantity: 4, face: 4 },
        createdAt: 2000,
      },
    });
    const outcomeMiss = resolveChallenge(roomMiss, hands);
    expect(outcomeMiss?.challengerWon).toBe(false);
    expect(outcomeMiss?.loserUids).toEqual(["p3"]);
  });

  it("skips eliminated players when advancing turn order", () => {
    const room = makeBaseRoom();
    room.players.p2.diceCount = 0;
    expect(getNextActiveUid(room.turnOrder, room.players, "p1")).toBe("p3");
    expect(getNextActiveUid(room.turnOrder, room.players, "p3")).toBe("p1");
  });

  it("returns null default next bid when table maximum is reached", () => {
    expect(getDefaultNextBid({ quantity: 5, face: 6 }, 5, false)).toBeNull();
  });

  it("recognizes TV host and VIP player as room controllers", () => {
    const room = makeBaseRoom({ hostId: "tv1", tvHostUid: "tv1", vipUid: "p1" });
    expect(isRoomController(room, "tv1")).toBe(true);
    expect(isRoomController(room, "p1")).toBe(true);
    expect(isRoomController(room, "p2")).toBe(false);

    const botFirstPlayers = {
      ...room.players,
      p1: { ...room.players.p1, isBot: true },
    };
    expect(getFirstHumanUid(["p1", "p2", "p3"], botFirstPlayers)).toBe("p2");
  });

  it("generates Jackbox Stage Director prompts for every game phase", () => {
    expect(buildLobbyPrompt(0, "PUMP").tone).toBe("neutral");
    expect(buildLobbyPrompt(3, "PUMP").tone).toBe("hype");

    const rolling = buildRollingPrompt(2, 1, 3);
    expect(rolling.headline).toContain("ROUND 2");
    expect(rolling.subtext).toContain("1 of 3");

    const openBid = buildBiddingPrompt("Jake", null, null, 1);
    expect(openBid.headline).toBe("JAKE'S TURN — OPEN THE BIDDING!");

    const activeBid = buildBiddingPrompt(
      "Jake",
      { quantity: 4, face: 5, bidderUid: "p1", timestamp: 1 },
      "Alex",
      1,
    );
    expect(activeBid.headline).toBe("JAKE'S TURN — RAISE THE BID OR CALL LIAR!");
    expect(activeBid.subtext).toContain("4 FIVES");

    const liar = buildChallengePrompt("Alex", "liar", { quantity: 4, face: 5 });
    expect(liar.headline).toBe(
      "ALEX CALLED LIAR ON 4 FIVES — REVEALING ALL CUPS!",
    );
    expect(liar.tone).toBe("danger");

    const room = makeBaseRoom();
    const hands: Record<string, PlayerHand> = {
      p1: { uid: "p1", roundNumber: 1, dice: [2, 2, 3, 4, 5], rolledAt: 1 },
      p2: { uid: "p2", roundNumber: 1, dice: [2, 3, 4, 5, 6], rolledAt: 1 },
      p3: { uid: "p3", roundNumber: 1, dice: [3, 5, 6], rolledAt: 1 },
    };
    room.challenge = {
      type: "liar",
      challengerUid: "p2",
      bidderUid: "p1",
      bid: { quantity: 5, face: 5 },
      createdAt: 1,
    };
    const outcome = resolveChallenge(room, hands)!;
    const outcomePrompt = buildOutcomeStagePrompt(room, outcome);
    expect(outcomePrompt.headline).toBe("ALEX LOSES A DIE — 4 REMAINING");
    expect(outcomePrompt.tone).toBe("danger");

    const winnerPrompt = buildWinnerPrompt("Maya", "PUMP");
    expect(winnerPrompt.headline).toBe("MAYA WINS THE TABLE!");
    expect(winnerPrompt.tone).toBe("winner");
  });
});
