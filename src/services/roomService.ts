import type {
  ChallengeType,
  DieFace,
  GameSettings,
  PlayerHand,
  Room,
} from "../types/game";

export interface RoomService {
  readonly mode: "firebase" | "demo";

  ensureIdentity(preferredUid?: string): Promise<string>;

  /** Create a Jackbox-style room hosted on a 16:9 TV (TV is not seated as a player) */
  createTvRoom(): Promise<{ roomCode: string; uid: string }>;

  /** Attach/reconnect a TV Stage display to an existing room */
  joinAsTv(
    roomCode: string,
    existingUid?: string,
  ): Promise<{ roomCode: string; uid: string }>;

  /** Create a room directly from a phone (creator is seated as VIP host) */
  createRoom(playerName: string): Promise<{ roomCode: string; uid: string }>;

  /** Join a room as a phone player controller */
  joinRoom(
    roomCode: string,
    playerName: string,
    existingUid?: string,
  ): Promise<{ roomCode: string; uid: string }>;

  leaveRoom(roomCode: string, uid: string): Promise<void>;

  kickPlayer(roomCode: string, controllerUid: string, targetUid: string): Promise<void>;

  /** VIP or TV host skips the current AFK player's turn during bidding */
  skipAfkTurn(roomCode: string, controllerUid: string): Promise<void>;

  updateSettings(
    roomCode: string,
    controllerUid: string,
    settings: GameSettings,
  ): Promise<void>;

  addBot(roomCode: string, controllerUid: string): Promise<void>;

  /** Drive computer player actions (rolling, bidding, revealing) for the room controller */
  syncBots?(room: Room, controllerUid: string): void;

  /** Cancel any pending computer player timers for a room */
  stopBots?(roomCode: string): void;

  startGame(roomCode: string, controllerUid: string): Promise<void>;

  rollMyCup(roomCode: string, uid: string): Promise<DieFace[]>;

  placeBid(
    roomCode: string,
    uid: string,
    quantity: number,
    face: DieFace,
  ): Promise<void>;

  callChallenge(
    roomCode: string,
    uid: string,
    type: ChallengeType,
  ): Promise<void>;

  /** Copies the player's own private hand into public room.revealedHands during reveal phase */
  publishMyRevealedHand(roomCode: string, uid: string): Promise<void>;

  advanceAfterReveal(roomCode: string, uid: string): Promise<void>;

  playAgain(roomCode: string, controllerUid: string): Promise<void>;

  setConnected(roomCode: string, uid: string, isConnected: boolean): Promise<void>;

  subscribeRoom(
    roomCode: string,
    onUpdate: (room: Room | null) => void,
    onError: (err: Error) => void,
  ): () => void;

  /**
   * Subscribes ONLY to the local player's own private hand (`privateHands/{uid}`).
   * Never used by the TV Stage.
   */
  subscribeMyPrivateHand(
    roomCode: string,
    uid: string,
    onUpdate: (hand: PlayerHand | null) => void,
    onError: (err: Error) => void,
  ): () => void;
}
