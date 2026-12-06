export type DieFace = 1 | 2 | 3 | 4 | 5 | 6;

export type ClientRole = "tv" | "player";

export type RoomStatus = "lobby" | "playing" | "finished";

export type RoundPhase = "rolling" | "bidding" | "reveal";

export type ChallengeType = "liar" | "spot_on";

export type StagePromptTone = "neutral" | "hype" | "danger" | "winner";

export interface StagePrompt {
  headline: string;
  subtext: string;
  tone: StagePromptTone;
}

export interface GameSettings {
  startingDice: 3 | 5 | 6;
  wildOnes: boolean;
  allowSpotOn: boolean;
}

export interface Player {
  uid: string;
  name: string;
  avatarColor?: string;
  diceCount: number;
  /** Total match wins across rematches in this room */
  score: number;
  isConnected: boolean;
  isBot?: boolean;
  joinedAt: number;
  rolledRound: number;
}

export interface Bid {
  quantity: number;
  face: DieFace;
  bidderUid: string;
  timestamp: number;
}

export interface PlayerHand {
  uid: string;
  roundNumber: number;
  dice: DieFace[];
  rolledAt: number;
}

export interface Challenge {
  type: ChallengeType;
  challengerUid: string;
  bidderUid: string;
  bid: {
    quantity: number;
    face: DieFace;
  };
  createdAt: number;
}

export interface RoundOutcome {
  type: ChallengeType;
  bid: {
    quantity: number;
    face: DieFace;
  };
  bidderUid: string;
  challengerUid: string;
  actualCount: number;
  wildsCounted: number;
  challengerWon: boolean;
  loserUids: string[];
  gainerUid: string | null;
  nextStarterUid: string;
  headline: string;
  detail: string;
}

export interface Room {
  roomCode: string;
  status: RoomStatus;
  /** UID of the room creator (TV stage UID when hosted on TV, or host player UID) */
  hostId: string;
  /** Dedicated TV stage UID if hosted on a TV, otherwise null */
  tvHostUid: string | null;
  /** First seated human player who has VIP host controls on their phone */
  vipUid: string | null;
  createdAt: number;
  updatedAt: number;
  settings: GameSettings;
  players: Record<string, Player>;
  turnOrder: string[];
  currentTurnUid: string | null;
  roundNumber: number;
  roundPhase: RoundPhase;
  currentBid: Bid | null;
  bidHistory: Bid[];
  challenge: Challenge | null;
  /** Publicly revealed hands populated ONLY during roundPhase === "reveal" */
  revealedHands: Record<string, PlayerHand>;
  /** Guided Jackbox-style stage banner rendered on the TV and phone */
  stagePrompt: StagePrompt;
  winnerUid: string | null;
  lastActionText: string;
}

export interface SessionInfo {
  uid: string;
  roomCode: string;
  playerName: string;
  mode: "firebase" | "demo";
  role: ClientRole;
}
