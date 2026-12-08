import { describe, expect, it } from "vitest";
import { parseLocationRoute } from "./routing";

describe("URL short-route parsing", () => {
  it("resolves /tv and /tv/CODE directly into Liar's Dice TV stage", () => {
    expect(parseLocationRoute("/tv", "")).toEqual({
      page: "liars-dice",
      roomCode: "",
      role: "tv",
    });
    expect(parseLocationRoute("/tv/", "")).toEqual({
      page: "liars-dice",
      roomCode: "",
      role: "tv",
    });
    expect(parseLocationRoute("/tv/ulyd", "")).toEqual({
      page: "liars-dice",
      roomCode: "ULYD",
      role: "tv",
    });
    expect(parseLocationRoute("/tv", "?room=pump")).toEqual({
      page: "liars-dice",
      roomCode: "PUMP",
      role: "tv",
    });
  });

  it("preserves legacy /liars-dice, /, and /cast-receiver routes", () => {
    expect(parseLocationRoute("/", "")).toEqual({
      page: "hub",
      roomCode: "",
      role: null,
    });
    expect(parseLocationRoute("/liars-dice", "?room=pump&role=tv")).toEqual({
      page: "liars-dice",
      roomCode: "PUMP",
      role: "tv",
    });
    expect(parseLocationRoute("/liars-dice", "?room=pump")).toEqual({
      page: "liars-dice",
      roomCode: "PUMP",
      role: null,
    });
    expect(parseLocationRoute("/cast-receiver", "")).toEqual({
      page: "cast-receiver",
      roomCode: "",
      role: "tv",
    });
  });
});
