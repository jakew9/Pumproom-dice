import { describe, expect, it } from "vitest";
import { CAST_APP_ID, CAST_NAMESPACE, isCastCancelError } from "./cast";

describe("Chromecast integration helpers", () => {
  it("uses the registered Pump Room Arcade Cast App ID and namespace", () => {
    expect(CAST_APP_ID).toBe("FDED2175");
    expect(CAST_NAMESPACE).toBe("urn:x-cast:com.pumproom.dice");
  });

  it("recognizes user-dismissed Cast picker errors cleanly", () => {
    expect(isCastCancelError("cancel")).toBe(true);
    expect(isCastCancelError({ code: "cancel" })).toBe(true);
    expect(isCastCancelError({ message: "cancel" })).toBe(true);
    expect(isCastCancelError(new Error("session_error"))).toBe(false);
    expect(isCastCancelError(null)).toBe(false);
  });
});
