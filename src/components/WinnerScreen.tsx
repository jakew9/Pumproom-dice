import { Crown, LogOut, RotateCcw, Trophy } from "lucide-react";
import { isRoomController } from "../game/rules";
import type { Room } from "../types/game";

interface WinnerScreenProps {
  room: Room;
  uid: string;
  onPlayAgain: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  busy: boolean;
}

export function WinnerScreen({
  room,
  uid,
  onPlayAgain,
  onLeaveRoom,
  busy,
}: WinnerScreenProps) {
  const isController = isRoomController(room, uid);
  const winner = room.winnerUid ? room.players[room.winnerUid] : null;
  const iWon = room.winnerUid === uid;

  const standings = room.turnOrder
    .map((id) => room.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .sort((a, b) => b.score - a.score || b.diceCount - a.diceCount);

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-center max-w-md mx-auto px-4 py-8">
      <div className="w-full rounded-3xl border border-amber-500/35 bg-studio-card p-6 text-center shadow-studio space-y-6">
        <div className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-400 shadow-glow">
          <Trophy className="w-8 h-8" />
        </div>

        <div>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-amber-400">
            {iWon ? "Victory!" : "Match Complete"}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-white">
            {winner?.name ?? "Champion"} Wins!
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Last cup standing in Room {room.roomCode}
          </p>
        </div>

        {/* Scoreboard */}
        <div className="rounded-2xl border border-white/5 bg-studio-elevated p-3 text-left">
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400 mb-2 px-1">
            Table Standings
          </p>
          <ul className="space-y-1.5">
            {standings.map((p, idx) => (
              <li
                key={p.uid}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${
                  p.uid === room.winnerUid
                    ? "bg-amber-500/15 text-white border border-amber-500/30"
                    : "text-slate-300"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs text-slate-500 w-4">
                    #{idx + 1}
                  </span>
                  <span className="truncate font-medium">
                    {p.name}
                    {p.uid === uid && (
                      <span className="ml-1 text-xs text-amber-400">(You)</span>
                    )}
                  </span>
                  {p.uid === room.winnerUid && (
                    <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  )}
                </div>
                <span className="font-mono text-xs font-bold text-amber-300 shrink-0">
                  {p.score} {p.score === 1 ? "win" : "wins"}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2.5">
          {isController ? (
            <button
              type="button"
              disabled={busy}
              onClick={onPlayAgain}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-500 py-4 font-display text-base font-bold text-slate-950 shadow-glow hover:bg-amber-400 disabled:opacity-40 active:scale-[0.99] transition"
            >
              <RotateCcw className="w-4 h-4" />
              Back to Lobby (Rematch)
            </button>
          ) : (
            <div className="rounded-xl border border-white/10 bg-studio-elevated py-3 text-xs text-slate-400">
              Waiting for{" "}
              <span className="text-amber-400 font-semibold">
                {room.players[room.hostId]?.name ?? "Host"}
              </span>{" "}
              to start a rematch...
            </div>
          )}

          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-studio-elevated py-3 text-sm font-medium text-slate-300 hover:text-white hover:border-white/20 transition"
          >
            <LogOut className="w-4 h-4" />
            Leave Table
          </button>
        </div>
      </div>
    </div>
  );
}
