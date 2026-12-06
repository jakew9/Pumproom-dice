import type {
  Bid,
  Challenge,
  DieFace,
  GameSettings,
  Player,
  PlayerHand,
  Room,
  RoundOutcome,
  StagePrompt,
} from "../types/game";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // 24 unambiguous uppercase letters

export const DEFAULT_SETTINGS: GameSettings = {
  startingDice: 5,
  wildOnes: true,
  allowSpotOn: true,
};

export const FACE_NAMES: Record<DieFace, string> = {
  1: "Ones",
  2: "Twos",
  3: "Threes",
  4: "Fours",
  5: "Fives",
  6: "Sixes",
};

export const FACE_SINGULAR: Record<DieFace, string> = {
  1: "One",
  2: "Two",
  3: "Three",
  4: "Four",
  5: "Five",
  6: "Six",
};

export function generateRoomCode(): string {
  let code = "";
  const bytes = new Uint8Array(4);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 4; i++) {
      code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < 4; i++) {
      code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
    }
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
}

export function rollDice(count: number): DieFace[] {
  const result: DieFace[] = [];
  if (count <= 0) return result;

  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint32Array(count);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < count; i++) {
      result.push(((bytes[i] % 6) + 1) as DieFace);
    }
  } else {
    for (let i = 0; i < count; i++) {
      result.push((Math.floor(Math.random() * 6) + 1) as DieFace);
    }
  }
  return result.sort((a, b) => a - b);
}

export function getActiveUids(room: Pick<Room, "turnOrder" | "players">): string[] {
  return room.turnOrder.filter((uid) => {
    const player = room.players[uid];
    return player && player.diceCount > 0;
  });
}

export function getTotalDiceInPlay(players: Record<string, Player>): number {
  return Object.values(players).reduce((sum, p) => sum + Math.max(0, p.diceCount), 0);
}

export function getNextActiveUid(
  turnOrder: string[],
  players: Record<string, Player>,
  fromUid: string | null,
): string | null {
  const active = turnOrder.filter((uid) => players[uid] && players[uid].diceCount > 0);
  if (active.length === 0) return null;
  if (!fromUid) return active[0];

  const startIdx = turnOrder.indexOf(fromUid);
  if (startIdx === -1) return active[0];

  for (let offset = 1; offset <= turnOrder.length; offset++) {
    const candidate = turnOrder[(startIdx + offset) % turnOrder.length];
    if (players[candidate] && players[candidate].diceCount > 0) {
      return candidate;
    }
  }
  return active[0];
}

export function getMinQuantityForFace(
  face: DieFace,
  currentBid: Pick<Bid, "quantity" | "face"> | null,
  wildOnes: boolean,
): number {
  if (!currentBid) return 1;

  if (!wildOnes) {
    return face > currentBid.face ? currentBid.quantity : currentBid.quantity + 1;
  }

  // Classic Perudo / Liar's Dice wild-1 scaling
  if (currentBid.face === 1) {
    if (face === 1) {
      return currentBid.quantity + 1;
    }
    return currentBid.quantity * 2 + 1;
  }

  // Previous bid was non-1 (2..6)
  if (face === 1) {
    return Math.ceil(currentBid.quantity / 2);
  }

  return face > currentBid.face ? currentBid.quantity : currentBid.quantity + 1;
}

export function isValidBid(
  candidate: { quantity: number; face: DieFace },
  currentBid: Pick<Bid, "quantity" | "face"> | null,
  totalDiceInPlay: number,
  wildOnes: boolean,
): boolean {
  if (!Number.isInteger(candidate.quantity)) return false;
  if (candidate.quantity < 1 || candidate.quantity > totalDiceInPlay) return false;
  if (candidate.face < 1 || candidate.face > 6) return false;

  const minQty = getMinQuantityForFace(candidate.face, currentBid, wildOnes);
  return candidate.quantity >= minQty;
}

export function getDefaultNextBid(
  currentBid: Pick<Bid, "quantity" | "face"> | null,
  totalDiceInPlay: number,
  wildOnes: boolean,
): { quantity: number; face: DieFace } | null {
  if (totalDiceInPlay < 1) return null;

  if (!currentBid) {
    return {
      quantity: Math.min(totalDiceInPlay, Math.max(1, Math.floor(totalDiceInPlay / 6))),
      face: 2,
    };
  }

  // Try raising face at same quantity first (if non-wild-1 or non-1->non-1)
  if (currentBid.face !== 1 && currentBid.face < 6) {
    const sameQtyRaise: { quantity: number; face: DieFace } = {
      quantity: currentBid.quantity,
      face: (currentBid.face + 1) as DieFace,
    };
    if (isValidBid(sameQtyRaise, currentBid, totalDiceInPlay, wildOnes)) {
      return sameQtyRaise;
    }
  }

  // Try raising quantity by 1 on face 2 (or face 1 if wildOnes allows)
  const candidates: Array<{ quantity: number; face: DieFace }> = [];
  const faces: DieFace[] = [2, 3, 4, 5, 6, 1];
  for (const face of faces) {
    const minQty = getMinQuantityForFace(face, currentBid, wildOnes);
    if (minQty <= totalDiceInPlay) {
      candidates.push({ quantity: minQty, face });
    }
  }

  if (candidates.length === 0) return null;

  // Prefer lowest effective pressure: keep same face +1 if possible, otherwise smallest qty
  const sameFacePlusOne = candidates.find(
    (c) => c.face === currentBid.face && c.quantity === currentBid.quantity + 1,
  );
  if (sameFacePlusOne) return sameFacePlusOne;

  candidates.sort((a, b) => a.quantity - b.quantity || a.face - b.face);
  return candidates[0];
}

export function isDieMatchingBid(
  die: DieFace,
  bidFace: DieFace,
  wildOnes: boolean,
): "exact" | "wild" | "none" {
  if (die === bidFace) return "exact";
  if (wildOnes && bidFace !== 1 && die === 1) return "wild";
  return "none";
}

export function countMatchingDice(
  hands: Record<string, PlayerHand>,
  activeUids: string[],
  bidFace: DieFace,
  wildOnes: boolean,
): { total: number; wildsCounted: number } {
  let total = 0;
  let wildsCounted = 0;

  for (const uid of activeUids) {
    const hand = hands[uid];
    if (!hand) continue;
    for (const die of hand.dice) {
      const match = isDieMatchingBid(die, bidFace, wildOnes);
      if (match === "exact") {
        total += 1;
      } else if (match === "wild") {
        total += 1;
        wildsCounted += 1;
      }
    }
  }

  return { total, wildsCounted };
}

export function resolveChallenge(
  room: Room,
  hands: Record<string, PlayerHand>,
): RoundOutcome | null {
  const challenge: Challenge | null = room.challenge;
  if (!challenge) return null;

  const activeUids = getActiveUids(room);
  const { total: actualCount, wildsCounted } = countMatchingDice(
    hands,
    activeUids,
    challenge.bid.face,
    room.settings.wildOnes,
  );

  const bidder = room.players[challenge.bidderUid];
  const challenger = room.players[challenge.challengerUid];
  const bidderName = bidder?.name ?? "Bidder";
  const challengerName = challenger?.name ?? "Challenger";
  const faceLabel =
    actualCount === 1
      ? FACE_SINGULAR[challenge.bid.face]
      : FACE_NAMES[challenge.bid.face];

  if (challenge.type === "liar") {
    const challengerWon = actualCount < challenge.bid.quantity;
    const loserUid = challengerWon ? challenge.bidderUid : challenge.challengerUid;
    const loser = room.players[loserUid];
    const loserName = loser?.name ?? "Player";

    // Preview who starts next round: the loser if they still have dice after losing 1, else next active
    const simulatedPlayers: Record<string, Player> = { ...room.players };
    if (loser) {
      simulatedPlayers[loserUid] = {
        ...loser,
        diceCount: Math.max(0, loser.diceCount - 1),
      };
    }

    const nextStarterUid =
      simulatedPlayers[loserUid] && simulatedPlayers[loserUid].diceCount > 0
        ? loserUid
        : getNextActiveUid(room.turnOrder, simulatedPlayers, loserUid) ?? room.hostId;

    return {
      type: "liar",
      bid: challenge.bid,
      bidderUid: challenge.bidderUid,
      challengerUid: challenge.challengerUid,
      actualCount,
      wildsCounted,
      challengerWon,
      loserUids: [loserUid],
      gainerUid: null,
      nextStarterUid,
      headline: challengerWon ? "BLUFF CAUGHT!" : "BID WAS GOOD!",
      detail: challengerWon
        ? `Only ${actualCount} ${faceLabel} on the table (needed ${challenge.bid.quantity}). ${bidderName} loses a die.`
        : `There were ${actualCount} ${faceLabel} on the table (bid ${challenge.bid.quantity}). ${loserName} loses a die.`,
    };
  }

  // Spot On!
  const isExact = actualCount === challenge.bid.quantity;
  if (isExact) {
    const canGainDie = challenger && challenger.diceCount < room.settings.startingDice;
    const loserUids = canGainDie
      ? []
      : activeUids.filter((uid) => uid !== challenge.challengerUid);

    return {
      type: "spot_on",
      bid: challenge.bid,
      bidderUid: challenge.bidderUid,
      challengerUid: challenge.challengerUid,
      actualCount,
      wildsCounted,
      challengerWon: true,
      loserUids,
      gainerUid: canGainDie ? challenge.challengerUid : null,
      nextStarterUid: challenge.challengerUid,
      headline: "SPOT ON!!",
      detail: canGainDie
        ? `Exactly ${actualCount} ${faceLabel}! ${challengerName} wins back +1 die.`
        : `Exactly ${actualCount} ${faceLabel}! ${challengerName} is at max dice, so everyone else loses 1 die!`,
    };
  }

  const simulatedPlayers: Record<string, Player> = { ...room.players };
  if (challenger) {
    simulatedPlayers[challenge.challengerUid] = {
      ...challenger,
      diceCount: Math.max(0, challenger.diceCount - 1),
    };
  }
  const nextStarterUid =
    simulatedPlayers[challenge.challengerUid] &&
    simulatedPlayers[challenge.challengerUid].diceCount > 0
      ? challenge.challengerUid
      : getNextActiveUid(room.turnOrder, simulatedPlayers, challenge.challengerUid) ??
        room.hostId;

  return {
    type: "spot_on",
    bid: challenge.bid,
    bidderUid: challenge.bidderUid,
    challengerUid: challenge.challengerUid,
    actualCount,
    wildsCounted,
    challengerWon: false,
    loserUids: [challenge.challengerUid],
    gainerUid: null,
    nextStarterUid,
    headline: "MISSED SPOT ON!",
    detail: `Count was ${actualCount} ${faceLabel} (not ${challenge.bid.quantity}). ${challengerName} loses a die.`,
  };
}

export function formatBidText(bid: { quantity: number; face: DieFace }): string {
  const label = bid.quantity === 1 ? FACE_SINGULAR[bid.face] : FACE_NAMES[bid.face];
  return `${bid.quantity}× ${label}`;
}

export function formatBidSpoken(bid: { quantity: number; face: DieFace }): string {
  const label = bid.quantity === 1 ? FACE_SINGULAR[bid.face] : FACE_NAMES[bid.face];
  return `${bid.quantity} ${label.toUpperCase()}`;
}

const AVATAR_PALETTE = [
  "#f59e0b", // amber
  "#38bdf8", // sky
  "#10b981", // emerald
  "#f43f5e", // rose
  "#a855f7", // purple
  "#ec4899", // pink
  "#14b8a6", // teal
  "#f97316", // orange
];

export function pickAvatarColor(seed: string, indexHint = 0): string {
  if (indexHint >= 0 && indexHint < AVATAR_PALETTE.length) {
    return AVATAR_PALETTE[indexHint % AVATAR_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function getPlayerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function getFirstHumanUid(
  turnOrder: string[],
  players: Record<string, Player>,
): string | null {
  return turnOrder.find((id) => players[id] && !players[id].isBot) ?? null;
}

export function isRoomController(
  room: Pick<Room, "hostId" | "tvHostUid" | "vipUid">,
  uid: string,
): boolean {
  return uid === room.hostId || uid === room.tvHostUid || uid === room.vipUid;
}

export function buildLobbyPrompt(playerCount: number, roomCode: string): StagePrompt {
  if (playerCount < 2) {
    return {
      headline: `JOIN ROOM ${roomCode} ON YOUR PHONES`,
      subtext:
        playerCount === 0
          ? "Scan the QR code to grab the VIP controller seat"
          : "Need at least 2 players at the table to start",
      tone: "neutral",
    };
  }
  return {
    headline: `${playerCount} PLAYERS SEATED — READY TO ROLL!`,
    subtext: "VIP player or TV host can start the game anytime",
    tone: "hype",
  };
}

export function buildRollingPrompt(
  roundNumber: number,
  rolledCount: number,
  activeCount: number,
): StagePrompt {
  return {
    headline: `ROUND ${roundNumber} — SHAKE YOUR CUPS!`,
    subtext: `${rolledCount} of ${activeCount} cups locked in — peek privately on your phone`,
    tone: "hype",
  };
}

export function buildBiddingPrompt(
  activePlayerName: string,
  currentBid: Bid | null,
  bidderName: string | null,
  roundNumber: number,
): StagePrompt {
  const upperActive = activePlayerName.toUpperCase();
  if (!currentBid) {
    return {
      headline: `${upperActive}'S TURN — OPEN THE BIDDING!`,
      subtext: `Round ${roundNumber} · Make the opening claim on your phone`,
      tone: "hype",
    };
  }
  const spoken = formatBidSpoken(currentBid);
  return {
    headline: `${upperActive}'S TURN — RAISE THE BID OR CALL LIAR!`,
    subtext: `To beat: ${spoken} (bid by ${bidderName ?? "Table"})`,
    tone: "neutral",
  };
}

export function buildChallengePrompt(
  challengerName: string,
  challengeType: "liar" | "spot_on",
  bid: { quantity: number; face: DieFace },
): StagePrompt {
  const spoken = formatBidSpoken(bid);
  if (challengeType === "spot_on") {
    return {
      headline: `${challengerName.toUpperCase()} CALLED SPOT ON FOR ${spoken}!`,
      subtext: "Lifting every cup on stage — exact match wins a die!",
      tone: "hype",
    };
  }
  return {
    headline: `${challengerName.toUpperCase()} CALLED LIAR ON ${spoken} — REVEALING ALL CUPS!`,
    subtext: "Hands up! Counting every matching die on the table",
    tone: "danger",
  };
}

export function buildOutcomeStagePrompt(
  room: Room,
  outcome: RoundOutcome,
): StagePrompt {
  if (outcome.type === "spot_on" && outcome.challengerWon) {
    const caller = room.players[outcome.challengerUid]?.name ?? "Player";
    if (outcome.gainerUid) {
      const nextCount = Math.min(
        room.settings.startingDice,
        (room.players[outcome.gainerUid]?.diceCount ?? 0) + 1,
      );
      return {
        headline: `${caller.toUpperCase()} HIT SPOT ON — +1 DIE (${nextCount} TOTAL)!`,
        subtext: outcome.detail,
        tone: "hype",
      };
    }
    return {
      headline: `${caller.toUpperCase()} HIT SPOT ON — EVERYONE ELSE LOSES A DIE!`,
      subtext: outcome.detail,
      tone: "hype",
    };
  }

  const loserUid = outcome.loserUids[0];
  const loser = loserUid ? room.players[loserUid] : null;
  const loserName = (loser?.name ?? "Player").toUpperCase();
  const remaining = Math.max(0, (loser?.diceCount ?? 1) - 1);

  return {
    headline:
      remaining === 0
        ? `${loserName} IS ELIMINATED!`
        : `${loserName} LOSES A DIE — ${remaining} REMAINING`,
    subtext: outcome.detail,
    tone: "danger",
  };
}

export function buildWinnerPrompt(winnerName: string, roomCode: string): StagePrompt {
  return {
    headline: `${winnerName.toUpperCase()} WINS THE TABLE!`,
    subtext: `Last cup standing in Room ${roomCode}`,
    tone: "winner",
  };
}
