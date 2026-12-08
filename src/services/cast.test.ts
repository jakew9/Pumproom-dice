import { describe, expect, it } from "vitest";
import {
  CAST_APP_ID,
  CAST_NAMESPACE,
  CAST_SENDER_SCRIPT,
  isCastCancelError,
} from "./cast";

describe("Chromecast integration helpers", () => {
  it("uses the registered Pump Room Arcade Cast App ID, namespace, and valid loader URL", () => {
    expect(CAST_APP_ID).toBe("FDED2175");
    expect(CAST_NAMESPACE).toBe("urn:x-cast:com.pumproom.dice");
    expect(CAST_SENDER_SCRIPT).toBe(
      "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1",
    );
  });

  it("recognizes user-dismissed Cast picker errors cleanly", () => {
    expect(isCastCancelError("cancel")).toBe(true);
    expect(isCastCancelError({ code: "cancel" })).toBe(true);
    expect(isCastCancelError({ message: "cancel" })).toBe(true);
    expect(isCastCancelError(new Error("session_error"))).toBe(false);
    expect(isCastCancelError(null)).toBe(false);
  });
});
