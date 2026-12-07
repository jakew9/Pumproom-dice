import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  type UpdateData,
} from "firebase/firestore";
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
import { ensureAnonymousAuth, getFirebaseClients } from "./firebase";
import type { RoomService } from "./roomService";

const BOT_HANDS_STORAGE_KEY = "pumproom_dice_firebase_bot_hands_v1";

function randomBotUid(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `bot_${hex || Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Picks a single deterministic client (TV host when present, otherwise room host/VIP)
 * to orchestrate computer players so multiple devices never race on bot turns.
 */
export function isBotDriver(
  room: Pick<Room, "hostId" | "tvHostUid" | "vipUid">,
  uid: string,
): boolean {
  if (room.tvHostUid) {
    return room.tvHostUid === uid;
  }
  if (room.hostId) {
    return room.hostId === uid;
  }
  return room.vipUid === uid;
}

export class FirebaseRoomService implements RoomService {
  readonly mode = "firebase" as const;
  private botHands = new Map<string, PlayerHand>();
  private botTurnTimers = new Map<string, { key: string; timer: number }>();
  private botActionInFlight = new Set<string>();

  private loadStoredBotHands(): Record<string, PlayerHand> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.sessionStorage.getItem(BOT_HANDS_STORAGE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) as Record<string, PlayerHand>;
    } catch {
      return {};
    }
  }

  private saveStoredBotHands(map: Record<string, PlayerHand>): void {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(BOT_HANDS_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }

  private getOrCreateBotHand(
    roomCode: string,
    roundNumber: number,
    botUid: string,
    diceCount: number,
  ): PlayerHand {
    const key = `${roomCode}:${roundNumber}:${botUid}`;
    const cached = this.botHands.get(key);
    if (cached && cached.roundNumber === roundNumber && cached.dice.length === diceCount) {
      return cached;
    }

    const stored = this.loadStoredBotHands();
    const fromStorage = stored[key];
    if (
      fromStorage &&
      fromStorage.roundNumber === roundNumber &&
      fromStorage.dice.length === diceCount
    ) {
      this.botHands.set(key, fromStorage);
      return fromStorage;
    }

    const hand: PlayerHand = {
      uid: botUid,
      roundNumber,
      dice: rollDice(diceCount),
      rolledAt: Date.now(),
    };
    this.botHands.set(key, hand);
    stored[key] = hand;
    this.saveStoredBotHands(stored);
    return hand;
  }

  private clearBotHandsForRoom(roomCode: string): void {
    const prefix = `${roomCode}:`;
    for (const key of Array.from(this.botHands.keys())) {
      if (key.startsWith(prefix)) {
        this.botHands.delete(key);
      }
    }
    const stored = this.loadStoredBotHands();
    let changed = false;
    for (const key of Object.keys(stored)) {
      if (key.startsWith(prefix)) {
        delete stored[key];
        changed = true;
      }
    }
    if (changed) {
      this.saveStoredBotHands(stored);
    }
  }

  stopBots(roomCode: string): void {
    const existing = this.botTurnTimers.get(roomCode);
    if (existing && typeof window !== "undefined") {
      window.clearTimeout(existing.timer);
    }
    this.botTurnTimers.delete(roomCode);
  }

  async ensureIdentity(): Promise<string> {
    return ensureAnonymousAuth();
  }

  async createTvRoom(): Promise<{ roomCode: string; uid: string }> {
    const uid = await this.ensureIdentity();
    const { db } = getFirebaseClients();

    for (let attempt = 0; attempt < 8; attempt++) {
      const roomCode = generateRoomCode();
      const ref = doc(db, "rooms", roomCode);
      const existing = await getDoc(ref);
      if (existing.exists()) continue;

      const now = Date.now();
      const room: Room = {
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
        lastActionText: "TV Stage opened — scan the QR code to join!",
      };

      await setDoc(ref, room);
      return { roomCode, uid };
    }

    throw new Error("Could not allocate a unique room code. Please try again.");
  }

  async joinAsTv(rawRoomCode: string): Promise<{ roomCode: string; uid: string }> {
    const uid = await this.ensureIdentity();
    const roomCode = normalizeRoomCode(rawRoomCode);
    if (roomCode.length !== 4) {
      throw new Error("Room code must be 4 characters.");
    }

    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error(`Room ${roomCode} not found.`);
    }

    return { roomCode, uid };
  }

  async createRoom(playerName: string): Promise<{ roomCode: string; uid: string }> {
    const uid = await this.ensureIdentity();
    const { db } = getFirebaseClients();
    const trimmed = playerName.trim().slice(0, 18) || "Player";

    for (let attempt = 0; attempt < 8; attempt++) {
      const roomCode = generateRoomCode();
      const ref = doc(db, "rooms", roomCode);
      const existing = await getDoc(ref);
      if (existing.exists()) continue;

      const now = Date.now();
      const room: Room = {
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
        lastActionText: `${trimmed} created the room.`,
      };

      await setDoc(ref, room);
      return { roomCode, uid };
    }

    throw new Error("Could not allocate a unique room code. Please try again.");
  }

  async joinRoom(
    rawRoomCode: string,
    playerName: string,
  ): Promise<{ roomCode: string; uid: string }> {
    const uid = await this.ensureIdentity();
    const roomCode = normalizeRoomCode(rawRoomCode);
    if (roomCode.length !== 4) {
      throw new Error("Room code must be 4 characters.");
    }

    const trimmed = playerName.trim().slice(0, 18) || "Player";
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error(`Room ${roomCode} not found. Double-check the 4-letter code.`);
      }

      const room = snap.data() as Room;
      const now = Date.now();

      // Reconnecting existing player
      if (room.players[uid]) {
        const existingPlayer = room.players[uid];
        const nextPlayers = {
          ...room.players,
          [uid]: {
            ...existingPlayer,
            isConnected: true,
            name: room.status === "lobby" ? trimmed : existingPlayer.name,
          },
        };
        if (room.status === "lobby") {
          tx.update(ref, {
            players: nextPlayers,
            updatedAt: now,
          });
        } else {
          tx.update(ref, {
            players: nextPlayers,
            updatedAt: now,
          });
        }
        return;
      }

      if (room.status !== "lobby") {
        throw new Error("That game is already in progress.");
      }

      if (room.turnOrder.length >= 8) {
        throw new Error("This room is full (max 8 players).");
      }

      const nextTurnOrder = [...room.turnOrder, uid];
      const nextPlayers = {
        ...room.players,
        [uid]: {
          uid,
          name: trimmed,
          avatarColor: pickAvatarColor(uid, room.turnOrder.length),
          diceCount: room.settings.startingDice,
          score: 0,
          isConnected: true,
          joinedAt: now,
          rolledRound: 0,
        },
      };

      const nextVipUid = room.vipUid ?? getFirstHumanUid(nextTurnOrder, nextPlayers);

      tx.update(ref, {
        players: nextPlayers,
        turnOrder: nextTurnOrder,
        vipUid: nextVipUid,
        stagePrompt: buildLobbyPrompt(nextTurnOrder.length, roomCode),
        updatedAt: now,
        lastActionText: `${trimmed} joined the table.`,
      });
    });

    return { roomCode, uid };
  }

  async leaveRoom(roomCode: string, uid: string): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;

    const room = snap.data() as Room;

    // If the TV host exits in lobby with no human players seated, clean up the room
    if (uid === room.tvHostUid && !room.players[uid]) {
      this.stopBots(roomCode);
      if (
        room.status === "lobby" &&
        !getFirstHumanUid(room.turnOrder, room.players)
      ) {
        this.clearBotHandsForRoom(roomCode);
        await deleteDoc(ref);
      }
      return;
    }

    if (!room.players[uid]) return;

    if (room.status === "lobby") {
      const remainingOrder = room.turnOrder.filter((id) => id !== uid);
      const nextPlayers = { ...room.players };
      const leavingName = nextPlayers[uid]?.name ?? "Player";
      delete nextPlayers[uid];

      const nextHumanUid = getFirstHumanUid(remainingOrder, nextPlayers);
      if (!nextHumanUid && !room.tvHostUid && room.hostId === uid) {
        this.stopBots(roomCode);
        this.clearBotHandsForRoom(roomCode);
        await deleteDoc(ref);
        return;
      }

      const nextVipUid = room.vipUid === uid ? nextHumanUid : room.vipUid;

      const patch: UpdateData<Room> = {
        players: nextPlayers,
        turnOrder: remainingOrder,
        vipUid: nextVipUid,
        stagePrompt: buildLobbyPrompt(remainingOrder.length, room.roomCode),
        updatedAt: Date.now(),
        lastActionText: `${leavingName} left the lobby.`,
      };

      if (room.hostId === uid && !room.tvHostUid && nextHumanUid) {
        patch.hostId = nextHumanUid;
      }

      await updateDoc(ref, patch);
      return;
    }

    await this.setConnected(roomCode, uid, false);
  }

  async addBot(roomCode: string, controllerUid: string): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Room not found.");
      const room = snap.data() as Room;
      if (!isRoomController(room, controllerUid)) {
        throw new Error("Only the TV or VIP host can add computer players.");
      }
      if (room.status !== "lobby") {
        throw new Error("Computer players can only be added in the lobby.");
      }
      if (room.turnOrder.length >= 8) {
        throw new Error("Room is full (max 8 players).");
      }

      const usedNames = new Set(Object.values(room.players).map((p) => p.name));
      const available = BOT_NAMES.filter((n) => !usedNames.has(n));
      const botName = available[0] ?? `Computer ${room.turnOrder.length + 1}`;
      const botUid = randomBotUid();
      const now = Date.now();

      const nextOrder = [...room.turnOrder, botUid];
      const nextPlayers = {
        ...room.players,
        [botUid]: {
          uid: botUid,
          name: botName,
          avatarColor: pickAvatarColor(botUid, room.turnOrder.length),
          diceCount: room.settings.startingDice,
          score: 0,
          isConnected: true,
          isBot: true,
          joinedAt: now,
          rolledRound: 0,
        },
      };

      tx.update(ref, {
        players: nextPlayers,
        turnOrder: nextOrder,
        stagePrompt: buildLobbyPrompt(nextOrder.length, room.roomCode),
        updatedAt: now,
        lastActionText: `${botName} (Computer) pulled up a chair.`,
      });
    });
  }

  async kickPlayer(
    roomCode: string,
    controllerUid: string,
    targetUid: string,
  ): Promise<void> {
    if (controllerUid === targetUid) return;
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (!isRoomController(room, controllerUid)) {
        throw new Error("Only the TV or VIP host can remove players.");
      }
      const target = room.players[targetUid];
      if (!target) return;

      const now = Date.now();
      if (room.status === "lobby") {
        const nextPlayers = { ...room.players };
        delete nextPlayers[targetUid];
        const nextOrder = room.turnOrder.filter((id) => id !== targetUid);
        const nextVipUid =
          room.vipUid === targetUid
            ? getFirstHumanUid(nextOrder, nextPlayers)
            : room.vipUid;

        tx.update(ref, {
          players: nextPlayers,
          turnOrder: nextOrder,
          vipUid: nextVipUid,
          stagePrompt: buildLobbyPrompt(nextOrder.length, room.roomCode),
          updatedAt: now,
          lastActionText: `${target.name} was removed from the lobby.`,
        });
      } else {
        const updatedPlayers = {
          ...room.players,
          [targetUid]: {
            ...target,
            diceCount: 0,
            isConnected: false,
          },
        };
        const active = getActiveUids({
          turnOrder: room.turnOrder,
          players: updatedPlayers,
        });
        const nextTurn =
          room.currentTurnUid === targetUid
            ? getNextActiveUid(room.turnOrder, updatedPlayers, targetUid)
            : room.currentTurnUid;

        const patch: UpdateData<Room> = {
          players: updatedPlayers,
          currentTurnUid: nextTurn,
          updatedAt: now,
          lastActionText: `${target.name} was removed from the table.`,
        };

        if (active.length <= 1) {
          const winnerUid = active[0] ?? room.vipUid ?? room.hostId;
          if (updatedPlayers[winnerUid]) {
            updatedPlayers[winnerUid] = {
              ...updatedPlayers[winnerUid],
              score: updatedPlayers[winnerUid].score + 1,
            };
          }
          patch.status = "finished";
          patch.winnerUid = winnerUid;
          patch.players = updatedPlayers;
          patch.stagePrompt = buildWinnerPrompt(
            updatedPlayers[winnerUid]?.name ?? "Champion",
            room.roomCode,
          );
        } else if (room.roundPhase === "rolling") {
          const rolledCount = active.filter(
            (id) => updatedPlayers[id].rolledRound === room.roundNumber,
          ).length;
          if (rolledCount === active.length) {
            patch.roundPhase = "bidding";
            const starter = nextTurn ? updatedPlayers[nextTurn]?.name ?? "Player" : "Player";
            patch.stagePrompt = buildBiddingPrompt(starter, null, null, room.roundNumber);
          } else {
            patch.stagePrompt = buildRollingPrompt(
              room.roundNumber,
              rolledCount,
              active.length,
            );
          }
        } else if (room.roundPhase === "bidding" && nextTurn) {
          const activeName = updatedPlayers[nextTurn]?.name ?? "Player";
          const bidderName = room.currentBid
            ? updatedPlayers[room.currentBid.bidderUid]?.name ?? null
            : null;
          patch.stagePrompt = buildBiddingPrompt(
            activeName,
            room.currentBid,
            bidderName,
            room.roundNumber,
          );
        }

        tx.update(ref, patch);
      }
    });
  }

  async skipAfkTurn(roomCode: string, controllerUid: string): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (!isRoomController(room, controllerUid)) {
        throw new Error("Only the TV or VIP host can skip an AFK turn.");
      }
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

      tx.update(ref, {
        currentTurnUid: nextTurnUid,
        stagePrompt: buildBiddingPrompt(
          nextName,
          room.currentBid,
          bidderName,
          room.roundNumber,
        ),
        updatedAt: Date.now(),
        lastActionText: `Skipped ${skippedName}'s AFK turn — now ${nextName}'s turn.`,
      });
    });
  }

  async updateSettings(
    roomCode: string,
    controllerUid: string,
    settings: GameSettings,
  ): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (!isRoomController(room, controllerUid) || room.status !== "lobby") return;

      const updatedPlayers = { ...room.players };
      for (const id of Object.keys(updatedPlayers)) {
        updatedPlayers[id] = {
          ...updatedPlayers[id],
          diceCount: settings.startingDice,
        };
      }

      tx.update(ref, {
        settings,
        players: updatedPlayers,
        updatedAt: Date.now(),
      });
    });
  }

  async startGame(roomCode: string, controllerUid: string): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Room not found.");
      const room = snap.data() as Room;
      if (!isRoomController(room, controllerUid)) {
        throw new Error("Only the TV or VIP host can start the game.");
      }
      if (room.turnOrder.length < 2) {
        throw new Error("Need at least 2 players to start.");
      }

      const updatedPlayers = { ...room.players };
      for (const id of room.turnOrder) {
        if (updatedPlayers[id]) {
          updatedPlayers[id] = {
            ...updatedPlayers[id],
            diceCount: room.settings.startingDice,
            rolledRound: 0,
          };
        }
      }

      const firstUid = room.turnOrder[0];
      tx.update(ref, {
        status: "playing",
        players: updatedPlayers,
        currentTurnUid: firstUid,
        roundNumber: 1,
        roundPhase: "rolling",
        currentBid: null,
        bidHistory: [],
        challenge: null,
        revealedHands: {},
        stagePrompt: buildRollingPrompt(1, 0, room.turnOrder.length),
        winnerUid: null,
        updatedAt: Date.now(),
        lastActionText: "Round 1 started — shake your cups!",
      });
    });
  }

  async rollMyCup(roomCode: string, uid: string): Promise<DieFace[]> {
    const { db } = getFirebaseClients();
    const roomRef = doc(db, "rooms", roomCode);
    const snap = await getDoc(roomRef);
    if (!snap.exists()) throw new Error("Room not found.");

    const room = snap.data() as Room;
    const player = room.players[uid];
    if (!player || player.diceCount <= 0) return [];
    if (room.status !== "playing" || room.roundPhase !== "rolling") return [];

    const dice = rollDice(player.diceCount);
    const handRef = doc(db, "rooms", roomCode, "privateHands", uid);
    const hand: PlayerHand = {
      uid,
      roundNumber: room.roundNumber,
      dice,
      rolledAt: Date.now(),
    };

    // Write strictly private hand under privateHands/{uid}
    await setDoc(handRef, hand);

    // Mark player rolled in room transaction and open bidding once all active players rolled
    await runTransaction(db, async (tx) => {
      const freshSnap = await tx.get(roomRef);
      if (!freshSnap.exists()) return;
      const fresh = freshSnap.data() as Room;
      if (fresh.status !== "playing" || fresh.roundPhase !== "rolling") return;
      if (!fresh.players[uid]) return;

      const updatedPlayers = {
        ...fresh.players,
        [uid]: {
          ...fresh.players[uid],
          rolledRound: fresh.roundNumber,
        },
      };

      const activeUids = fresh.turnOrder.filter(
        (id) => updatedPlayers[id] && updatedPlayers[id].diceCount > 0,
      );
      const rolledCount = activeUids.filter(
        (id) => updatedPlayers[id].rolledRound === fresh.roundNumber,
      ).length;
      const allRolled = rolledCount === activeUids.length;

      const starterName =
        fresh.currentTurnUid && updatedPlayers[fresh.currentTurnUid]
          ? updatedPlayers[fresh.currentTurnUid].name
          : "First player";

      tx.update(roomRef, {
        players: updatedPlayers,
        roundPhase: allRolled ? "bidding" : "rolling",
        stagePrompt: allRolled
          ? buildBiddingPrompt(starterName, null, null, fresh.roundNumber)
          : buildRollingPrompt(fresh.roundNumber, rolledCount, activeUids.length),
        updatedAt: Date.now(),
        lastActionText: allRolled
          ? `All cups down! ${starterName} opens the bidding.`
          : `${updatedPlayers[uid].name} locked in their cup.`,
      });
    });

    return dice;
  }

  async placeBid(
    roomCode: string,
    uid: string,
    quantity: number,
    face: DieFace,
  ): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Room not found.");
      const room = snap.data() as Room;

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

      tx.update(ref, {
        currentBid: newBid,
        bidHistory: [...room.bidHistory.slice(-11), newBid],
        currentTurnUid: nextTurnUid,
        stagePrompt: buildBiddingPrompt(
          nextPlayerName,
          newBid,
          bidderName,
          room.roundNumber,
        ),
        updatedAt: now,
        lastActionText: `${bidderName} bid ${formatBidText(newBid)}.`,
      });
    });
  }

  async callChallenge(
    roomCode: string,
    uid: string,
    type: ChallengeType,
  ): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    // Pre-read caller's own private hand so it reveals immediately with the challenge
    let myHand: PlayerHand | null = null;
    try {
      const myHandSnap = await getDoc(doc(db, "rooms", roomCode, "privateHands", uid));
      if (myHandSnap.exists()) {
        myHand = myHandSnap.data() as PlayerHand;
      }
    } catch {
      // Fallback: auto-publisher effect will publish it right after reveal begins
    }

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Room not found.");
      const room = snap.data() as Room;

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
      const nextRevealed: Record<string, PlayerHand> = { ...(room.revealedHands ?? {}) };
      if (myHand && myHand.roundNumber === room.roundNumber) {
        nextRevealed[uid] = myHand;
      }

      tx.update(ref, {
        roundPhase: "reveal",
        challenge: {
          type,
          challengerUid: uid,
          bidderUid: room.currentBid.bidderUid,
          bid: {
            quantity: room.currentBid.quantity,
            face: room.currentBid.face,
          },
          createdAt: now,
        },
        revealedHands: nextRevealed,
        stagePrompt: buildChallengePrompt(challengerName, type, room.currentBid),
        updatedAt: now,
        lastActionText: `${challengerName} called ${label}`,
      });
    });
  }

  async publishMyRevealedHand(roomCode: string, uid: string): Promise<void> {
    const { db } = getFirebaseClients();
    const myHandSnap = await getDoc(doc(db, "rooms", roomCode, "privateHands", uid));
    if (!myHandSnap.exists()) return;
    const myHand = myHandSnap.data() as PlayerHand;

    const roomRef = doc(db, "rooms", roomCode);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (room.status !== "playing" || room.roundPhase !== "reveal") return;
      if (!room.players[uid] || room.players[uid].diceCount <= 0) return;
      if (myHand.roundNumber !== room.roundNumber) return;

      const existing = room.revealedHands?.[uid];
      if (existing && existing.roundNumber === room.roundNumber) return;

      tx.update(roomRef, {
        revealedHands: {
          ...(room.revealedHands ?? {}),
          [uid]: myHand,
        },
        updatedAt: Date.now(),
      });
    });
  }

  async advanceAfterReveal(roomCode: string, uid: string): Promise<void> {
    const { db } = getFirebaseClients();
    const roomRef = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (room.status !== "playing" || room.roundPhase !== "reveal" || !room.challenge) {
        return;
      }
      if (!isRoomController(room, uid) && uid !== room.challenge.challengerUid) {
        throw new Error("Only the TV host, VIP, or challenger can start the next round.");
      }

      const hands = room.revealedHands ?? {};
      const outcome = resolveChallenge(room, hands);
      if (!outcome) return;

      const updatedPlayers = { ...room.players };
      for (const loserUid of outcome.loserUids) {
        if (updatedPlayers[loserUid]) {
          updatedPlayers[loserUid] = {
            ...updatedPlayers[loserUid],
            diceCount: Math.max(0, updatedPlayers[loserUid].diceCount - 1),
          };
        }
      }

      if (outcome.gainerUid && updatedPlayers[outcome.gainerUid]) {
        updatedPlayers[outcome.gainerUid] = {
          ...updatedPlayers[outcome.gainerUid],
          diceCount: Math.min(
            room.settings.startingDice,
            updatedPlayers[outcome.gainerUid].diceCount + 1,
          ),
        };
      }

      const survivingUids = getActiveUids({
        turnOrder: room.turnOrder,
        players: updatedPlayers,
      });

      const now = Date.now();
      if (survivingUids.length <= 1) {
        const winnerUid = survivingUids[0] ?? room.vipUid ?? room.hostId;
        if (updatedPlayers[winnerUid]) {
          updatedPlayers[winnerUid] = {
            ...updatedPlayers[winnerUid],
            score: updatedPlayers[winnerUid].score + 1,
          };
        }
        const winnerName = updatedPlayers[winnerUid]?.name ?? "Champion";
        tx.update(roomRef, {
          status: "finished",
          players: updatedPlayers,
          winnerUid,
          currentTurnUid: null,
          stagePrompt: buildWinnerPrompt(winnerName, room.roomCode),
          updatedAt: now,
          lastActionText: `${winnerName} wins the match!`,
        });
        return;
      }

      const nextRound = room.roundNumber + 1;
      tx.update(roomRef, {
        players: updatedPlayers,
        roundNumber: nextRound,
        roundPhase: "rolling",
        currentTurnUid: outcome.nextStarterUid,
        currentBid: null,
        bidHistory: [],
        challenge: null,
        revealedHands: {},
        stagePrompt: buildRollingPrompt(nextRound, 0, survivingUids.length),
        updatedAt: now,
        lastActionText: `Round ${nextRound} — shake your cups!`,
      });
    });
  }

  async playAgain(roomCode: string, controllerUid: string): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (!isRoomController(room, controllerUid)) {
        throw new Error("Only the TV or VIP host can start a rematch.");
      }

      const updatedPlayers = { ...room.players };
      for (const id of room.turnOrder) {
        if (updatedPlayers[id]) {
          updatedPlayers[id] = {
            ...updatedPlayers[id],
            diceCount: room.settings.startingDice,
            rolledRound: 0,
          };
        }
      }

      tx.update(ref, {
        status: "lobby",
        players: updatedPlayers,
        currentTurnUid: null,
        roundNumber: 0,
        roundPhase: "rolling",
        currentBid: null,
        bidHistory: [],
        challenge: null,
        revealedHands: {},
        stagePrompt: buildLobbyPrompt(room.turnOrder.length, room.roomCode),
        winnerUid: null,
        updatedAt: Date.now(),
        lastActionText: "Back in the lobby for a rematch!",
      });
    });

    this.stopBots(roomCode);
    this.clearBotHandsForRoom(roomCode);
  }

  syncBots(room: Room, controllerUid: string): void {
    if (!isBotDriver(room, controllerUid) || room.status !== "playing") {
      this.stopBots(room.roomCode);
      return;
    }

    const activeBots = getActiveUids(room).filter((id) => room.players[id]?.isBot);
    if (activeBots.length === 0) {
      this.stopBots(room.roomCode);
      return;
    }

    if (room.roundPhase === "rolling") {
      this.stopBots(room.roomCode);
      const needsRoll = activeBots.some(
        (id) => (room.players[id]?.rolledRound ?? 0) < room.roundNumber,
      );
      if (needsRoll) {
        void this.rollBotsForRound(room.roomCode, controllerUid, room.roundNumber);
      }
      return;
    }

    if (room.roundPhase === "reveal") {
      this.stopBots(room.roomCode);
      const needsReveal = activeBots.some(
        (id) => room.revealedHands?.[id]?.roundNumber !== room.roundNumber,
      );
      if (needsReveal) {
        void this.publishBotRevealedHands(room.roomCode, controllerUid, room.roundNumber);
      }
      return;
    }

    // Bidding phase: act only when the active turn belongs to a computer player
    const activeUid = room.currentTurnUid;
    const activePlayer = activeUid ? room.players[activeUid] : null;
    if (!activeUid || !activePlayer || !activePlayer.isBot || activePlayer.diceCount <= 0) {
      this.stopBots(room.roomCode);
      return;
    }

    if (typeof window === "undefined") return;
    const turnKey = `${room.roomCode}:${room.roundNumber}:${activeUid}:${room.bidHistory.length}`;
    const existing = this.botTurnTimers.get(room.roomCode);
    if (existing && existing.key === turnKey) {
      return;
    }

    this.stopBots(room.roomCode);
    const timer = window.setTimeout(() => {
      this.botTurnTimers.delete(room.roomCode);
      void this.executeBotTurn(
        room.roomCode,
        controllerUid,
        activeUid,
        room.roundNumber,
        room.bidHistory.length,
      );
    }, 1100);

    this.botTurnTimers.set(room.roomCode, { key: turnKey, timer });
  }

  private async rollBotsForRound(
    roomCode: string,
    controllerUid: string,
    roundNumber: number,
  ): Promise<void> {
    const flightKey = `${roomCode}:roll:${roundNumber}`;
    if (this.botActionInFlight.has(flightKey)) return;
    this.botActionInFlight.add(flightKey);

    try {
      const { db } = getFirebaseClients();
      const roomRef = doc(db, "rooms", roomCode);

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) return;
        const room = snap.data() as Room;
        if (
          room.status !== "playing" ||
          room.roundPhase !== "rolling" ||
          room.roundNumber !== roundNumber ||
          !isBotDriver(room, controllerUid)
        ) {
          return;
        }

        const updatedPlayers = { ...room.players };
        let rolledAny = false;
        for (const id of room.turnOrder) {
          const player = updatedPlayers[id];
          if (
            player &&
            player.isBot &&
            player.diceCount > 0 &&
            player.rolledRound < room.roundNumber
          ) {
            this.getOrCreateBotHand(roomCode, room.roundNumber, id, player.diceCount);
            updatedPlayers[id] = {
              ...player,
              rolledRound: room.roundNumber,
            };
            rolledAny = true;
          }
        }

        if (!rolledAny) return;

        const activeUids = room.turnOrder.filter(
          (id) => updatedPlayers[id] && updatedPlayers[id].diceCount > 0,
        );
        const rolledCount = activeUids.filter(
          (id) => updatedPlayers[id].rolledRound === room.roundNumber,
        ).length;
        const allRolled = rolledCount === activeUids.length;

        const starterName =
          room.currentTurnUid && updatedPlayers[room.currentTurnUid]
            ? updatedPlayers[room.currentTurnUid].name
            : "First player";

        tx.update(roomRef, {
          players: updatedPlayers,
          roundPhase: allRolled ? "bidding" : "rolling",
          stagePrompt: allRolled
            ? buildBiddingPrompt(starterName, null, null, room.roundNumber)
            : buildRollingPrompt(room.roundNumber, rolledCount, activeUids.length),
          updatedAt: Date.now(),
          lastActionText: allRolled
            ? `All cups down! ${starterName} opens the bidding.`
            : "Computer players locked in their cups.",
        });
      });
    } catch {
      // Transient transaction conflict will retry on next snapshot
    } finally {
      this.botActionInFlight.delete(flightKey);
    }
  }

  private async executeBotTurn(
    roomCode: string,
    controllerUid: string,
    botUid: string,
    roundNumber: number,
    expectedBidCount: number,
  ): Promise<void> {
    const flightKey = `${roomCode}:turn:${roundNumber}:${botUid}:${expectedBidCount}`;
    if (this.botActionInFlight.has(flightKey)) return;
    this.botActionInFlight.add(flightKey);

    try {
      const { db } = getFirebaseClients();
      const roomRef = doc(db, "rooms", roomCode);

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) return;
        const room = snap.data() as Room;
        if (
          room.status !== "playing" ||
          room.roundPhase !== "bidding" ||
          room.roundNumber !== roundNumber ||
          room.currentTurnUid !== botUid ||
          room.bidHistory.length !== expectedBidCount ||
          !isBotDriver(room, controllerUid)
        ) {
          return;
        }

        const bot = room.players[botUid];
        if (!bot || !bot.isBot || bot.diceCount <= 0) return;

        const botHand = this.getOrCreateBotHand(
          roomCode,
          room.roundNumber,
          botUid,
          bot.diceCount,
        );
        const decision = decideBotMove(room, botHand);
        const now = Date.now();
        const totalDice = getTotalDiceInPlay(room.players);

        if (
          decision.action === "bid" &&
          isValidBid(
            { quantity: decision.quantity, face: decision.face },
            room.currentBid,
            totalDice,
            room.settings.wildOnes,
          )
        ) {
          const newBid = {
            quantity: decision.quantity,
            face: decision.face,
            bidderUid: botUid,
            timestamp: now,
          };
          const nextTurnUid = getNextActiveUid(room.turnOrder, room.players, botUid);
          const nextPlayerName = nextTurnUid
            ? room.players[nextTurnUid]?.name ?? "Next player"
            : "Next player";

          tx.update(roomRef, {
            currentBid: newBid,
            bidHistory: [...room.bidHistory.slice(-11), newBid],
            currentTurnUid: nextTurnUid,
            stagePrompt: buildBiddingPrompt(
              nextPlayerName,
              newBid,
              bot.name,
              room.roundNumber,
            ),
            updatedAt: now,
            lastActionText: `${bot.name} bid ${formatBidText(newBid)}.`,
          });
          return;
        }

        if (!room.currentBid) return;

        const challengeType: ChallengeType =
          decision.action === "spot_on" && room.settings.allowSpotOn
            ? "spot_on"
            : "liar";
        const label = challengeType === "liar" ? "LIAR!" : "SPOT ON!";

        const nextRevealed: Record<string, PlayerHand> = {
          ...(room.revealedHands ?? {}),
        };
        for (const id of getActiveUids(room)) {
          const p = room.players[id];
          if (p && p.isBot && p.diceCount > 0) {
            nextRevealed[id] = this.getOrCreateBotHand(
              roomCode,
              room.roundNumber,
              id,
              p.diceCount,
            );
          }
        }

        tx.update(roomRef, {
          roundPhase: "reveal",
          challenge: {
            type: challengeType,
            challengerUid: botUid,
            bidderUid: room.currentBid.bidderUid,
            bid: {
              quantity: room.currentBid.quantity,
              face: room.currentBid.face,
            },
            createdAt: now,
          },
          revealedHands: nextRevealed,
          stagePrompt: buildChallengePrompt(bot.name, challengeType, room.currentBid),
          updatedAt: now,
          lastActionText: `${bot.name} called ${label}`,
        });
      });
    } catch {
      // Transient transaction conflict will retry on next snapshot
    } finally {
      this.botActionInFlight.delete(flightKey);
    }
  }

  private async publishBotRevealedHands(
    roomCode: string,
    controllerUid: string,
    roundNumber: number,
  ): Promise<void> {
    const flightKey = `${roomCode}:reveal:${roundNumber}`;
    if (this.botActionInFlight.has(flightKey)) return;
    this.botActionInFlight.add(flightKey);

    try {
      const { db } = getFirebaseClients();
      const roomRef = doc(db, "rooms", roomCode);

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) return;
        const room = snap.data() as Room;
        if (
          room.status !== "playing" ||
          room.roundPhase !== "reveal" ||
          room.roundNumber !== roundNumber ||
          !isBotDriver(room, controllerUid)
        ) {
          return;
        }

        const nextRevealed: Record<string, PlayerHand> = {
          ...(room.revealedHands ?? {}),
        };
        let updatedAny = false;
        for (const id of getActiveUids(room)) {
          const p = room.players[id];
          if (
            p &&
            p.isBot &&
            p.diceCount > 0 &&
            nextRevealed[id]?.roundNumber !== room.roundNumber
          ) {
            nextRevealed[id] = this.getOrCreateBotHand(
              roomCode,
              room.roundNumber,
              id,
              p.diceCount,
            );
            updatedAny = true;
          }
        }

        if (!updatedAny) return;

        tx.update(roomRef, {
          revealedHands: nextRevealed,
          updatedAt: Date.now(),
        });
      });
    } catch {
      // Retry on next snapshot if needed
    } finally {
      this.botActionInFlight.delete(flightKey);
    }
  }

  async setConnected(roomCode: string, uid: string, isConnected: boolean): Promise<void> {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const room = snap.data() as Room;
        if (!room.players[uid]) return;
        if (room.players[uid].isConnected === isConnected) return;

        tx.update(ref, {
          players: {
            ...room.players,
            [uid]: {
              ...room.players[uid],
              isConnected,
            },
          },
          updatedAt: Date.now(),
        });
      });
    } catch {
      // Non-fatal presence update
    }
  }

  subscribeRoom(
    roomCode: string,
    onUpdate: (room: Room | null) => void,
    onError: (err: Error) => void,
  ): () => void {
    const { db } = getFirebaseClients();
    const ref = doc(db, "rooms", roomCode);
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        const data = snap.data() as Room;
        onUpdate({
          ...data,
          revealedHands: data.revealedHands ?? {},
          stagePrompt:
            data.stagePrompt ??
            buildLobbyPrompt(data.turnOrder?.length ?? 0, data.roomCode),
        });
      },
      (error) => onError(error),
    );
  }

  subscribeMyPrivateHand(
    roomCode: string,
    uid: string,
    onUpdate: (hand: PlayerHand | null) => void,
    onError: (err: Error) => void,
  ): () => void {
    const { db } = getFirebaseClients();
    const myHandRef = doc(db, "rooms", roomCode, "privateHands", uid);
    return onSnapshot(
      myHandRef,
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        onUpdate(snap.data() as PlayerHand);
      },
      (error) => onError(error),
    );
  }
}
