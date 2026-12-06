import { isFirebaseConfigured } from "./firebase";
import { FirebaseRoomService } from "./firebaseRoomService";
import { LocalDemoRoomService } from "./localDemoRoomService";
import type { RoomService } from "./roomService";

const firebaseService = new FirebaseRoomService();
const demoService = new LocalDemoRoomService();

export function getRoomService(mode?: "firebase" | "demo"): RoomService {
  if (mode === "demo") return demoService;
  if (mode === "firebase" && isFirebaseConfigured) return firebaseService;
  return isFirebaseConfigured ? firebaseService : demoService;
}

export { isFirebaseConfigured };
