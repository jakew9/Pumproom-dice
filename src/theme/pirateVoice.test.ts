import { describe, expect, it } from "vitest";
import {
  buildBiddingPrompt,
  buildChallengePrompt,
  buildLobbyPrompt,
  buildOutcomeStagePrompt,
  buildRollingPrompt,
  buildWinnerPrompt,
  resolveChallenge,
} from "../game/rules";
import type { PlayerHand, Room } from "../types/game";
import {
  formatRevealVerdict,
  pirateHeadline,
  pirateOutcomeHeadline,
  piratePrompt,
  pirateSubtext,
} from "./pirateVoice";

describe("Flying Dutchman voice layer", () => {
  it("translates engine prompts while preserving names, codes and counts", () => {
    expect(piratePrompt(buildLobbyPrompt(0, "ULYD")).headline).toBe(
      "BOARD THE SHIP — CREW CODE ULYD",
    );
    expect(piratePrompt(buildRollingPrompt(3, 2, 4))).toMatchObject({
      headline: "ROUND 3 — RATTLE YER BONES!",
      subtext: "2 of 4 cups slammed down — peek in secret, matey",
    });

    const bid = piratePrompt(
      buildBiddingPrompt(
        "Jake",
        { quantity: 4, face: 5, bidderUid: "p1", timestamp: 1 },
        "Anne Bonny",
        2,
      ),
    );
    expect(bid.headline).toBe("JAKE'S WAGER — RAISE IT OR CRY LIAR!");
    expect(bid.subtext).toBe("Wager to beat: 4 FIVES (staked by Anne Bonny)");

    expect(
      piratePrompt(buildChallengePrompt("Alex", "liar", { quantity: 4, face: 5 })).headline,
    ).toBe("ALEX CRIES LIAR ON 4 FIVES! LIFT THE CUPS!");

    expect(piratePrompt(buildWinnerPrompt("Maya", "PUMP"))).toMatchObject({
      headline: "MAYA CLAIMS THE CURSED GOLD!",
      subtext: "Last cup standin' aboard PUMP",
    });
  });

  it("translates reveal outcome headlines and names who loses a die immediately", () => {
    expect(pirateOutcomeHeadline("BLUFF CAUGHT!")).toBe("BLUFF SCUTTLED!");
    expect(pirateOutcomeHeadline("BID WAS GOOD!")).toBe("THE WAGER HELD TRUE!");
    expect(pirateOutcomeHeadline("SPOT ON!!")).toBe("SPOT ON, BY THE DEEP!");
    expect(pirateOutcomeHeadline("MISSED SPOT ON!")).toBe("SPOT ON SUNK!");

    expect(pirateHeadline("JAKE LOSES A DIE — 4 REMAINING")).toBe(
      "JAKE LOSES A DIE — 4 LEFT!",
    );
    expect(pirateHeadline("JAKE IS ELIMINATED!")).toBe(
      "JAKE LOSES THEIR LAST DIE — SENT TO THE DEEP!",
    );

    const room: Room = {
      roomCode: "PUMP",
      status: "playing",
      hostId: "p1",
      tvHostUid: null,
      vipUid: "p1",
      createdAt: 1,
      updatedAt: 1,
      settings: { startingDice: 5, wildOnes: true, allowSpotOn: true },
      players: {
        p1: { uid: "p1", name: "Jake", diceCount: 5, score: 0, isConnected: true, joinedAt: 1, rolledRound: 1 },
        p2: { uid: "p2", name: "Bob", diceCount: 5, score: 0, isConnected: true, joinedAt: 2, rolledRound: 1 },
      },
      turnOrder: ["p1", "p2"],
      currentTurnUid: "p1",
      roundNumber: 1,
      roundPhase: "reveal",
      currentBid: { quantity: 2, face: 4, bidderUid: "p2", timestamp: 2 },
      bidHistory: [],
      challenge: {
        type: "liar",
        challengerUid: "p1",
        bidderUid: "p2",
        bid: { quantity: 2, face: 4 },
        createdAt: 3,
      },
      revealedHands: {},
      stagePrompt: { headline: "", subtext: "", tone: "danger" },
      winnerUid: null,
      lastActionText: "",
    };
    const hands: Record<string, PlayerHand> = {
      p1: { uid: "p1", roundNumber: 1, dice: [4, 2, 3, 5, 6], rolledAt: 1 },
      p2: { uid: "p2", roundNumber: 1, dice: [4, 2, 3, 5, 6], rolledAt: 1 },
    };
    const outcome = resolveChallenge(room, hands)!;
    expect(formatRevealVerdict(room, outcome)).toBe("JAKE LOSES A DIE!");
    expect(piratePrompt(buildOutcomeStagePrompt(room, outcome)).headline).toBe(
      "JAKE LOSES A DIE — 4 LEFT!",
    );
    expect(pirateSubtext(outcome.detail)).toBe(
      "There were 2 Fours on the table (bid 2). Jake loses a die.",
    );
  });

  it("handles names containing apostrophes and dashes", () => {
    expect(pirateHeadline("D'ARCY — JR'S TURN — OPEN THE BIDDING!")).toBe(
      "D'ARCY — JR'S WAGER — OPEN THE BIDDING!",
    );
  });

  it("passes through unknown prompts untouched", () => {
    expect(pirateHeadline("SOMETHING CUSTOM")).toBe("SOMETHING CUSTOM");
    expect(pirateSubtext("Plain detail text")).toBe("Plain detail text");
  });
});
