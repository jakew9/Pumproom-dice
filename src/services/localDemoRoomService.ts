import { BOT_NAMES, decideBotMove } from "../game/bot";
import {
  DEFAULT_SETTINGS,
  buildBiddingPrompt,
  buildChallengePrompt,
  buildLobbyPrompt,
  buildRollingPrompt,
  buildWinnerPrompt,
  formatBidText,
  generateRoomCode,
  getActiveUids,
  getFirstHumanUid,
  getNextActiveUid,
  getTotalDiceInPlay,
  isRoomController,
  isValidBid,
  normalizeRoomCode,
  pickAvatarColor,
  resolveChallenge,
  rollDice,
} from "../game/rules";
import type {
  ChallengeType,
  DieFace,
  GameSettings,
  PlayerHand,
  Room,
} from "../types/game";
import type { RoomService } from "./roomService";

const STORE_KEY = "pumproom_dice_demo_store_v2";
const CHANNEL_NAME = "pumproom-dice-demo-sync-v2";

interface DemoStore {
  rooms: Record<string, Room>;
  privateHands: Record<string, Record<string, PlayerHand>>;
}

function readStore(): DemoStore {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return { rooms: {}, privateHands: {} };
    const parsed = JSON.parse(raw) as Partial<DemoStore>;
    return {
      rooms: parsed.rooms ?? {},
      privateHands: parsed.privateHands ?? {},
    };
  } catch {
    return { rooms: {}, privateHands: {} };
  }
}

function writeStore(store: DemoStore): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage error
  }
}

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex || Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Local Demo Mode RoomService:
 * - Zero Firebase setup required
 * - Syncs across multiple browser tabs (TV tab + Phone controller tabs!) via BroadcastChannel + localStorage
 * - Includes built-in AI bluffing bots so a solo tester can run a full Jackbox table immediately
 */
export class LocalDemoRoomService implements RoomService {
  readonly mode = "demo" as const;
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<() => void>();
  private botTimers = new Map<string, number>();

  constructor() {
    if (typeof window !== "undefined") {
      if ("BroadcastChannel" in window) {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = () => this.notifyAll();
      }
      window.addEventListener("storage", (event) => {
        if (event.key === STORE_KEY) {
          this.notifyAll();
        }
      });
    }
  }

  private broadcast(): void {
    this.notifyAll();
    try {
      this.channel?.postMessage({ type: "sync", ts: Date.now() });
    } catch {
      // Ignore closed channel
    }
  }

  private notifyAll(): void {
    this.listeners.forEach((cb) => cb());
  }

  async ensureIdentity(preferredUid?: string): Promise<string> {
    if (preferredUid) return preferredUid;
    return randomId("demo");
  }

  async createTvRoom(): Promise<{ roomCode: string; uid: string }> {
    const uid = await this.ensureIdentity();
    const store = readStore();

    let roomCode = generateRoomCode();
    while (store.rooms[roomCode]) {
      roomCode = generateRoomCode();
    }

    const now = Date.now();
    store.rooms[roomCode] = {
      roomCode,
      status: "lobby",
      hostId: uid,
      tvHostUid: uid,
      vipUid: null,
      createdAt: now,
      updatedAt: now,
      settings: { ...DEFAULT_SETTINGS },
      players: {},
      turnOrder: [],
      currentTurnUid: null,
      roundNumber: 0,
      roundPhase: "rolling",
      currentBid: null,
      bidHistory: [],
      challenge: null,
      revealedHands: {},
      stagePrompt: buildLobbyPrompt(0, roomCode),
      winnerUid: null,
      lastActionText: "TV Stage opened — join from another tab or add AI bots!",
    };
    store.privateHands[roomCode] = {};

    writeStore(store);
    this.broadcast();
    return { roomCode, uid };
  }

  async joinAsTv(
    rawRoomCode: string,
    existingUid?: string,
  ): Promise<{ roomCode: string; uid: string }> {
    const uid = await this.ensureIdentity(existingUid);
    const roomCode = normalizeRoomCode(rawRoomCode);
    if (roomCode.length !== 4) {
      throw new Error("Room code must be 4 characters.");
    }
    const store = readStore();
    if (!store.rooms[roomCode]) {
      throw new Error(`Demo room ${roomCode} was not found in this browser.`);
    }
    return { roomCode, uid };
  }

  async createRoom(playerName: string): Promise<{ roomCode: string; uid: string }> {
    const uid = await this.ensureIdentity();
    const store = readStore();
    const trimmed = playerName.trim().slice(0, 18) || "Player";

    let roomCode = generateRoomCode();
    while (store.rooms[roomCode]) {
      roomCode = generateRoomCode();
    }

    const now = Date.now();
    store.rooms[roomCode] = {
      roomCode,
      status: "lobby",
      hostId: uid,
      tvHostUid: null,
      vipUid: uid,
      createdAt: now,
      updatedAt: now,
      settings: { ...DEFAULT_SETTINGS },
      players: {
        [uid]: {
          uid,
          name: trimmed,
          avatarColor: pickAvatarColor(uid, 0),
          diceCount: DEFAULT_SETTINGS.startingDice,
          score: 0,
          isConnected: true,
          joinedAt: now,
          rolledRound: 0,
        },
      },
      turnOrder: [uid],
      currentTurnUid: null,
      roundNumber: 0,
      roundPhase: "rolling",
      currentBid: null,
      bidHistory: [],
      challenge: null,
      revealedHands: {},
      stagePrompt: buildLobbyPrompt(1, roomCode),
      winnerUid: null,
      lastActionText: `${trimmed} opened a Demo room.`,
    };
    store.privateHands[roomCode] = {};

    writeStore(store);
    this.broadcast();
    return { roomCode, uid };
  }

  async joinRoom(
    rawRoomCode: string,
    playerName: string,
    existingUid?: string,
  ): Promise<{ roomCode: string; uid: string }> {
    const uid = await this.ensureIdentity(existingUid);
    const roomCode = normalizeRoomCode(rawRoomCode);
    if (roomCode.length !== 4) {
      throw new Error("Room code must be 4 characters.");
    }

    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room) {
      throw new Error(`Demo room ${roomCode} was not found in this browser.`);
    }

    const trimmed = playerName.trim().slice(0, 18) || "Player";
    const now = Date.now();

    if (room.players[uid]) {
      room.players[uid] = {
        ...room.players[uid],
        isConnected: true,
        name: room.status === "lobby" ? trimmed : room.players[uid].name,
      };
      room.updatedAt = now;
      writeStore(store);
      this.broadcast();
      return { roomCode, uid };
    }

    if (room.status !== "lobby") {
      throw new Error("That game is already in progress.");
    }
    if (room.turnOrder.length >= 8) {
      throw new Error("This room is full (max 8 players).");
    }

    room.players[uid] = {
      uid,
      name: trimmed,
      avatarColor: pickAvatarColor(uid, room.turnOrder.length),
      diceCount: room.settings.startingDice,
      score: 0,
      isConnected: true,
      joinedAt: now,
      rolledRound: 0,
    };
    room.turnOrder = [...room.turnOrder, uid];
    room.vipUid = room.vipUid ?? getFirstHumanUid(room.turnOrder, room.players);
    room.stagePrompt = buildLobbyPrompt(room.turnOrder.length, roomCode);
    room.updatedAt = now;
    room.lastActionText = `${trimmed} joined the table.`;

    writeStore(store);
    this.broadcast();
    return { roomCode, uid };
  }

  async addBot(roomCode: string, controllerUid: string): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || !isRoomController(room, controllerUid) || room.status !== "lobby") return;
    if (room.turnOrder.length >= 8) {
      throw new Error("Room is full (max 8 players).");
    }

    const usedNames = new Set(Object.values(room.players).map((p) => p.name));
    const available = BOT_NAMES.filter((n) => !usedNames.has(n));
    const botName = available[0] ?? `Bot ${room.turnOrder.length + 1}`;
    const botUid = randomId("bot");
    const now = Date.now();

    room.players[botUid] = {
      uid: botUid,
      name: botName,
      avatarColor: pickAvatarColor(botUid, room.turnOrder.length),
      diceCount: room.settings.startingDice,
      score: 0,
      isConnected: true,
      isBot: true,
      joinedAt: now,
      rolledRound: 0,
    };
    room.turnOrder = [...room.turnOrder, botUid];
    room.stagePrompt = buildLobbyPrompt(room.turnOrder.length, roomCode);
    room.updatedAt = now;
    room.lastActionText = `${botName} (AI) pulled up a chair.`;

    writeStore(store);
    this.broadcast();
  }

  async leaveRoom(roomCode: string, uid: string): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room) return;

    if (uid === room.tvHostUid && !room.players[uid]) {
      if (room.status === "lobby" && room.turnOrder.length === 0) {
        delete store.rooms[roomCode];
        delete store.privateHands[roomCode];
        writeStore(store);
        this.broadcast();
      }
      return;
    }

    if (!room.players[uid]) return;

    if (room.status === "lobby") {
      const remaining = room.turnOrder.filter((id) => id !== uid);
      const leavingName = room.players[uid].name;
      delete room.players[uid];
      room.turnOrder = remaining;

      const humanRemaining = remaining.filter((id) => !room.players[id]?.isBot);
      if (humanRemaining.length === 0 && !room.tvHostUid) {
        delete store.rooms[roomCode];
        delete store.privateHands[roomCode];
      } else {
        if (room.hostId === uid && !room.tvHostUid && humanRemaining.length > 0) {
          room.hostId = humanRemaining[0];
        }
        if (room.vipUid === uid) {
          room.vipUid = getFirstHumanUid(remaining, room.players);
        }
        room.stagePrompt = buildLobbyPrompt(remaining.length, roomCode);
        room.updatedAt = Date.now();
        room.lastActionText = `${leavingName} left the lobby.`;
      }
      writeStore(store);
      this.broadcast();
      return;
    }

    await this.setConnected(roomCode, uid, false);
  }

  async kickPlayer(
    roomCode: string,
    controllerUid: string,
    targetUid: string,
  ): Promise<void> {
    if (controllerUid === targetUid) return;
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || !isRoomController(room, controllerUid)) return;
    const target = room.players[targetUid];
    if (!target) return;

    const now = Date.now();
    if (room.status === "lobby") {
      delete room.players[targetUid];
      room.turnOrder = room.turnOrder.filter((id) => id !== targetUid);
      if (room.vipUid === targetUid) {
        room.vipUid = getFirstHumanUid(room.turnOrder, room.players);
      }
      room.stagePrompt = buildLobbyPrompt(room.turnOrder.length, room.roomCode);
      room.lastActionText = `${target.name} was removed.`;
    } else {
      room.players[targetUid] = { ...target, diceCount: 0, isConnected: false };
      if (room.currentTurnUid === targetUid) {
        room.currentTurnUid = getNextActiveUid(room.turnOrder, room.players, targetUid);
      }
      const active = getActiveUids(room);
      if (active.length <= 1) {
        const winnerUid = active[0] ?? room.vipUid ?? room.hostId;
        room.status = "finished";
        room.winnerUid = winnerUid;
        if (room.players[winnerUid]) {
          room.players[winnerUid].score += 1;
        }
        room.stagePrompt = buildWinnerPrompt(
          room.players[winnerUid]?.name ?? "Champion",
          room.roomCode,
        );
      } else if (room.roundPhase === "rolling") {
        const rolledCount = active.filter(
          (id) => room.players[id].rolledRound === room.roundNumber,
        ).length;
        if (rolledCount === active.length) {
          room.roundPhase = "bidding";
          const starter = room.currentTurnUid
            ? room.players[room.currentTurnUid]?.name ?? "Player"
            : "Player";
          room.stagePrompt = buildBiddingPrompt(starter, null, null, room.roundNumber);
        } else {
          room.stagePrompt = buildRollingPrompt(
            room.roundNumber,
            rolledCount,
            active.length,
          );
        }
      } else if (room.roundPhase === "bidding" && room.currentTurnUid) {
        const activeName = room.players[room.currentTurnUid]?.name ?? "Player";
        const bidderName = room.currentBid
          ? room.players[room.currentBid.bidderUid]?.name ?? null
          : null;
        room.stagePrompt = buildBiddingPrompt(
          activeName,
          room.currentBid,
          bidderName,
          room.roundNumber,
        );
      }
      room.lastActionText = `${target.name} was removed from the table.`;
    }
    room.updatedAt = now;
    writeStore(store);
    this.broadcast();
    this.scheduleBotIfNeeded(roomCode);
  }

  async skipAfkTurn(roomCode: string, controllerUid: string): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || !isRoomController(room, controllerUid)) return;
    if (room.status !== "playing" || room.roundPhase !== "bidding" || !room.currentTurnUid) {
      return;
    }

    const skippedName = room.players[room.currentTurnUid]?.name ?? "Player";
    const nextTurnUid = getNextActiveUid(
      room.turnOrder,
      room.players,
      room.currentTurnUid,
    );
    if (!nextTurnUid || nextTurnUid === room.currentTurnUid) return;

    const nextName = room.players[nextTurnUid]?.name ?? "Player";
    const bidderName = room.currentBid
      ? room.players[room.currentBid.bidderUid]?.name ?? null
      : null;

    room.currentTurnUid = nextTurnUid;
    room.stagePrompt = buildBiddingPrompt(
      nextName,
      room.currentBid,
      bidderName,
      room.roundNumber,
    );
    room.updatedAt = Date.now();
    room.lastActionText = `Skipped ${skippedName}'s AFK turn — now ${nextName}'s turn.`;

    writeStore(store);
    this.broadcast();
    this.scheduleBotIfNeeded(roomCode);
  }

  async updateSettings(
    roomCode: string,
    controllerUid: string,
    settings: GameSettings,
  ): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || !isRoomController(room, controllerUid) || room.status !== "lobby") return;

    room.settings = settings;
    for (const p of Object.values(room.players)) {
      p.diceCount = settings.startingDice;
    }
    room.updatedAt = Date.now();
    writeStore(store);
    this.broadcast();
  }

  async startGame(roomCode: string, controllerUid: string): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room) throw new Error("Room not found.");
    if (!isRoomController(room, controllerUid)) {
      throw new Error("Only the TV or VIP host can start.");
    }
    if (room.turnOrder.length < 2) {
      throw new Error("Add a bot or another player (need at least 2) to start.");
    }

    for (const id of room.turnOrder) {
      room.players[id].diceCount = room.settings.startingDice;
      room.players[id].rolledRound = 0;
    }
    room.status = "playing";
    room.roundNumber = 1;
    room.roundPhase = "rolling";
    room.currentTurnUid = room.turnOrder[0];
    room.currentBid = null;
    room.bidHistory = [];
    room.challenge = null;
    room.revealedHands = {};
    room.winnerUid = null;
    room.updatedAt = Date.now();
    room.stagePrompt = buildRollingPrompt(1, 0, room.turnOrder.length);
    room.lastActionText = "Round 1 started — shake your cups!";
    store.privateHands[roomCode] = {};

    this.autoRollBots(store, roomCode);
    writeStore(store);
    this.broadcast();
    this.scheduleBotIfNeeded(roomCode);
  }

  private autoRollBots(store: DemoStore, roomCode: string): void {
    const room = store.rooms[roomCode];
    if (!room || room.status !== "playing" || room.roundPhase !== "rolling") return;
    if (!store.privateHands[roomCode]) store.privateHands[roomCode] = {};

    const now = Date.now();
    for (const uid of room.turnOrder) {
      const player = room.players[uid];
      if (player && player.isBot && player.diceCount > 0 && player.rolledRound < room.roundNumber) {
        store.privateHands[roomCode][uid] = {
          uid,
          roundNumber: room.roundNumber,
          dice: rollDice(player.diceCount),
          rolledAt: now,
        };
        player.rolledRound = room.roundNumber;
      }
    }

    const active = getActiveUids(room);
    const rolledCount = active.filter(
      (id) => room.players[id].rolledRound === room.roundNumber,
    ).length;

    if (rolledCount === active.length) {
      room.roundPhase = "bidding";
      const starter = room.currentTurnUid
        ? room.players[room.currentTurnUid]?.name ?? "Player"
        : "Player";
      room.stagePrompt = buildBiddingPrompt(starter, null, null, room.roundNumber);
      room.lastActionText = `All cups down! ${starter} opens the bidding.`;
    } else {
      room.stagePrompt = buildRollingPrompt(room.roundNumber, rolledCount, active.length);
    }
  }

  async rollMyCup(roomCode: string, uid: string): Promise<DieFace[]> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || room.status !== "playing" || room.roundPhase !== "rolling") return [];
    const player = room.players[uid];
    if (!player || player.diceCount <= 0) return [];

    const dice = rollDice(player.diceCount);
    if (!store.privateHands[roomCode]) store.privateHands[roomCode] = {};
    store.privateHands[roomCode][uid] = {
      uid,
      roundNumber: room.roundNumber,
      dice,
      rolledAt: Date.now(),
    };
    player.rolledRound = room.roundNumber;

    this.autoRollBots(store, roomCode);
    room.updatedAt = Date.now();
    writeStore(store);
    this.broadcast();
    this.scheduleBotIfNeeded(roomCode);

    return dice;
  }

  async placeBid(
    roomCode: string,
    uid: string,
    quantity: number,
    face: DieFace,
  ): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room) throw new Error("Room not found.");
    if (room.status !== "playing" || room.roundPhase !== "bidding") {
      throw new Error("Bidding is not open right now.");
    }
    if (room.currentTurnUid !== uid) {
      throw new Error("It is not your turn.");
    }

    const totalDice = getTotalDiceInPlay(room.players);
    if (!isValidBid({ quantity, face }, room.currentBid, totalDice, room.settings.wildOnes)) {
      throw new Error("That bid must raise the previous bid.");
    }

    const now = Date.now();
    const newBid = { quantity, face, bidderUid: uid, timestamp: now };
    const nextTurnUid = getNextActiveUid(room.turnOrder, room.players, uid);
    const bidderName = room.players[uid]?.name ?? "Player";
    const nextPlayerName = nextTurnUid
      ? room.players[nextTurnUid]?.name ?? "Next player"
      : "Next player";

    room.currentBid = newBid;
    room.bidHistory = [...room.bidHistory.slice(-11), newBid];
    room.currentTurnUid = nextTurnUid;
    room.stagePrompt = buildBiddingPrompt(
      nextPlayerName,
      newBid,
      bidderName,
      room.roundNumber,
    );
    room.updatedAt = now;
    room.lastActionText = `${bidderName} bid ${formatBidText(newBid)}.`;

    writeStore(store);
    this.broadcast();
    this.scheduleBotIfNeeded(roomCode);
  }

  async callChallenge(
    roomCode: string,
    uid: string,
    type: ChallengeType,
  ): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room) throw new Error("Room not found.");
    if (room.status !== "playing" || room.roundPhase !== "bidding") {
      throw new Error("Cannot challenge right now.");
    }
    if (room.currentTurnUid !== uid) {
      throw new Error("Only the active player can challenge.");
    }
    if (!room.currentBid) {
      throw new Error("No bid on the table to challenge.");
    }
    if (type === "spot_on" && !room.settings.allowSpotOn) {
      throw new Error("Spot On is disabled in this room.");
    }

    const now = Date.now();
    const challengerName = room.players[uid]?.name ?? "Player";
    const label = type === "liar" ? "LIAR!" : "SPOT ON!";

    // Copy all active private hands into public revealedHands ONLY on reveal
    const activeUids = getActiveUids(room);
    const roomPrivateHands = store.privateHands[roomCode] ?? {};
    const revealed: Record<string, PlayerHand> = {};
    for (const activeId of activeUids) {
      if (roomPrivateHands[activeId]) {
        revealed[activeId] = roomPrivateHands[activeId];
      }
    }

    room.roundPhase = "reveal";
    room.challenge = {
      type,
      challengerUid: uid,
      bidderUid: room.currentBid.bidderUid,
      bid: {
        quantity: room.currentBid.quantity,
        face: room.currentBid.face,
      },
      createdAt: now,
    };
    room.revealedHands = revealed;
    room.stagePrompt = buildChallengePrompt(challengerName, type, room.currentBid);
    room.updatedAt = now;
    room.lastActionText = `${challengerName} called ${label}`;

    writeStore(store);
    this.broadcast();
  }

  async publishMyRevealedHand(roomCode: string, uid: string): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || room.roundPhase !== "reveal") return;
    const hand = store.privateHands[roomCode]?.[uid];
    if (!hand || hand.roundNumber !== room.roundNumber) return;
    if (room.revealedHands?.[uid]?.roundNumber === room.roundNumber) return;

    room.revealedHands = {
      ...(room.revealedHands ?? {}),
      [uid]: hand,
    };
    room.updatedAt = Date.now();
    writeStore(store);
    this.broadcast();
  }

  async advanceAfterReveal(roomCode: string, uid: string): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || room.status !== "playing" || room.roundPhase !== "reveal" || !room.challenge) {
      return;
    }

    const isBotChallenger = Boolean(room.players[room.challenge.challengerUid]?.isBot);
    if (
      !isRoomController(room, uid) &&
      uid !== room.challenge.challengerUid &&
      !isBotChallenger
    ) {
      throw new Error("Only the TV host, VIP, or challenger can advance.");
    }

    const hands = room.revealedHands ?? {};
    const outcome = resolveChallenge(room, hands);
    if (!outcome) return;

    for (const loserUid of outcome.loserUids) {
      if (room.players[loserUid]) {
        room.players[loserUid].diceCount = Math.max(
          0,
          room.players[loserUid].diceCount - 1,
        );
      }
    }

    if (outcome.gainerUid && room.players[outcome.gainerUid]) {
      room.players[outcome.gainerUid].diceCount = Math.min(
        room.settings.startingDice,
        room.players[outcome.gainerUid].diceCount + 1,
      );
    }

    const surviving = getActiveUids(room);
    const now = Date.now();

    if (surviving.length <= 1) {
      const winnerUid = surviving[0] ?? room.vipUid ?? room.hostId;
      if (room.players[winnerUid]) {
        room.players[winnerUid].score += 1;
      }
      const winnerName = room.players[winnerUid]?.name ?? "Champion";
      room.status = "finished";
      room.winnerUid = winnerUid;
      room.currentTurnUid = null;
      room.stagePrompt = buildWinnerPrompt(winnerName, room.roomCode);
      room.updatedAt = now;
      room.lastActionText = `${winnerName} wins the match!`;
      writeStore(store);
      this.broadcast();
      return;
    }

    room.roundNumber += 1;
    room.roundPhase = "rolling";
    room.currentTurnUid = outcome.nextStarterUid;
    room.currentBid = null;
    room.bidHistory = [];
    room.challenge = null;
    room.revealedHands = {};
    room.stagePrompt = buildRollingPrompt(room.roundNumber, 0, surviving.length);
    room.updatedAt = now;
    room.lastActionText = `Round ${room.roundNumber} — shake your cups!`;

    this.autoRollBots(store, roomCode);
    writeStore(store);
    this.broadcast();
    this.scheduleBotIfNeeded(roomCode);
  }

  async playAgain(roomCode: string, controllerUid: string): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || !isRoomController(room, controllerUid)) return;

    for (const id of room.turnOrder) {
      room.players[id].diceCount = room.settings.startingDice;
      room.players[id].rolledRound = 0;
    }
    room.status = "lobby";
    room.currentTurnUid = null;
    room.roundNumber = 0;
    room.roundPhase = "rolling";
    room.currentBid = null;
    room.bidHistory = [];
    room.challenge = null;
    room.revealedHands = {};
    room.stagePrompt = buildLobbyPrompt(room.turnOrder.length, room.roomCode);
    room.winnerUid = null;
    room.updatedAt = Date.now();
    room.lastActionText = "Back in the lobby for a rematch!";
    store.privateHands[roomCode] = {};

    writeStore(store);
    this.broadcast();
  }

  async setConnected(roomCode: string, uid: string, isConnected: boolean): Promise<void> {
    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || !room.players[uid]) return;
    if (room.players[uid].isConnected === isConnected) return;
    room.players[uid].isConnected = isConnected;
    room.updatedAt = Date.now();
    writeStore(store);
    this.broadcast();
  }

  subscribeRoom(
    roomCode: string,
    onUpdate: (room: Room | null) => void,
    _onError: (err: Error) => void,
  ): () => void {
    const emit = () => {
      const store = readStore();
      const room = store.rooms[roomCode] ?? null;
      onUpdate(room ? structuredClone(room) : null);
    };
    this.listeners.add(emit);
    emit();
    this.scheduleBotIfNeeded(roomCode);
    return () => {
      this.listeners.delete(emit);
    };
  }

  subscribeMyPrivateHand(
    roomCode: string,
    uid: string,
    onUpdate: (hand: PlayerHand | null) => void,
    _onError: (err: Error) => void,
  ): () => void {
    const emit = () => {
      const store = readStore();
      const myHand = store.privateHands[roomCode]?.[uid] ?? null;
      onUpdate(myHand ? structuredClone(myHand) : null);
    };
    this.listeners.add(emit);
    emit();
    return () => {
      this.listeners.delete(emit);
    };
  }

  private scheduleBotIfNeeded(roomCode: string): void {
    if (typeof window === "undefined") return;
    const existingTimer = this.botTimers.get(roomCode);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      this.botTimers.delete(roomCode);
    }

    const store = readStore();
    const room = store.rooms[roomCode];
    if (!room || room.status !== "playing" || room.roundPhase !== "bidding") return;
    const activeUid = room.currentTurnUid;
    if (!activeUid) return;
    const activePlayer = room.players[activeUid];
    if (!activePlayer || !activePlayer.isBot || activePlayer.diceCount <= 0) return;

    const timer = window.setTimeout(() => {
      this.botTimers.delete(roomCode);
      const freshStore = readStore();
      const freshRoom = freshStore.rooms[roomCode];
      if (
        !freshRoom ||
        freshRoom.status !== "playing" ||
        freshRoom.roundPhase !== "bidding" ||
        freshRoom.currentTurnUid !== activeUid
      ) {
        return;
      }

      const botHand = freshStore.privateHands[roomCode]?.[activeUid];
      if (!botHand) return;
      const decision = decideBotMove(freshRoom, botHand);

      if (decision.action === "liar") {
        void this.callChallenge(roomCode, activeUid, "liar");
      } else if (decision.action === "spot_on") {
        void this.callChallenge(roomCode, activeUid, "spot_on");
      } else {
        void this.placeBid(roomCode, activeUid, decision.quantity, decision.face);
      }
    }, 1150);

    this.botTimers.set(roomCode, timer);
  }
}
