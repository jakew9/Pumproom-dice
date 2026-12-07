import { describe, expect, it } from "vitest";
import {
  buildBiddingPrompt,
  buildChallengePrompt,
  buildLobbyPrompt,
  buildRollingPrompt,
  buildWinnerPrompt,
} from "../game/rules";
import {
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

  it("translates reveal outcome headlines and details cleanly", () => {
    expect(pirateOutcomeHeadline("BLUFF CAUGHT!")).toBe("BLUFF SCUTTLED!");
    expect(pirateOutcomeHeadline("BID WAS GOOD!")).toBe("THE WAGER HELD TRUE!");
    expect(pirateOutcomeHeadline("SPOT ON!!")).toBe("SPOT ON, BY THE DEEP!");
    expect(pirateOutcomeHeadline("MISSED SPOT ON!")).toBe("SPOT ON SUNK!");

    expect(
      pirateSubtext("Only 3 Fours on the table (needed 5). Alex loses a die."),
    ).toBe("Only 3 Fours on the table (needed 5). Alex forfeits a bone.");
    expect(
      pirateSubtext("Exactly 3 Fours! Sam wins back +1 die."),
    ).toBe("Exactly 3 Fours! Sam claws back +1 bone.");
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
