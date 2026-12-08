import { normalizeRoomCode } from "./rules";
import type { ClientRole } from "../types/game";

export type AppPage = "hub" | "liars-dice" | "cast-receiver";

export interface ParsedRoute {
  page: AppPage;
  roomCode: string;
  role: ClientRole | null;
}

/**
 * Parses URL pathname and query string into active page, 4-letter room code, and role.
 * Supports:
 * - /                                   -> hub (or liars-dice if ?room=CODE)
 * - /liars-dice                         -> liars-dice
 * - /liars-dice?room=CODE&role=tv       -> liars-dice TV stage
 * - /tv                                 -> liars-dice auto-TV stage (creates or resumes TV room)
 * - /tv/CODE  (or /tv?room=CODE)        -> liars-dice TV stage attached to CODE
 * - /cast-receiver                      -> Chromecast CAF receiver
 */
export function parseLocationRoute(
  pathname: string,
  search: string,
): ParsedRoute {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(search);
  const queryCode = normalizeRoomCode(params.get("room") ?? "");
  const rawRole = params.get("role");
  const queryRole: ClientRole | null =
    rawRole === "tv" ? "tv" : rawRole === "player" ? "player" : null;

  if (cleanPath === "/cast-receiver" || cleanPath.startsWith("/cast-receiver/")) {
    return {
      page: "cast-receiver",
      roomCode: queryCode,
      role: "tv",
    };
  }

  if (cleanPath === "/tv" || cleanPath.startsWith("/tv/")) {
    const segment = cleanPath.slice("/tv".length).replace(/^\/+/, "");
    const pathCode = segment ? normalizeRoomCode(segment.split("/")[0] ?? "") : "";
    return {
      page: "liars-dice",
      roomCode: pathCode.length === 4 ? pathCode : queryCode,
      role: "tv",
    };
  }

  if (cleanPath === "/liars-dice" || cleanPath.startsWith("/liars-dice/")) {
    return {
      page: "liars-dice",
      roomCode: queryCode,
      role: queryRole,
    };
  }

  if (queryCode || queryRole === "tv") {
    return {
      page: "liars-dice",
      roomCode: queryCode,
      role: queryRole,
    };
  }

  return {
    page: "hub",
    roomCode: "",
    role: null,
  };
}
