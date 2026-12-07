import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Bot,
  Dices,
  LogIn,
  Monitor,
  PlusCircle,
  Sparkles,
  Wifi,
} from "lucide-react";
import { normalizeRoomCode } from "../game/rules";
import { DieSvg } from "./DieSvg";

interface LandingScreenProps {
  initialJoinCode: string;
  initialName: string;
  mode: "firebase" | "demo";
  firebaseAvailable: boolean;
  onModeChange: (mode: "firebase" | "demo") => void;
  onHostOnTv: () => Promise<void>;
  onCreateRoom: (playerName: string, botCount?: number) => Promise<void>;
  onPlaySolo: (playerName: string, botCount: number) => Promise<void>;
  onJoinRoom: (roomCode: string, playerName: string) => Promise<void>;
  onBackToHub?: () => void;
  error: string | null;
  busy: boolean;
}

export function LandingScreen({
  initialJoinCode,
  initialName,
  mode,
  firebaseAvailable,
  onModeChange,
  onHostOnTv,
  onCreateRoom,
  onPlaySolo,
  onJoinRoom,
  onBackToHub,
  error,
  busy,
}: LandingScreenProps) {
  const [view, setView] = useState<"home" | "create" | "solo" | "join">(
    initialJoinCode ? "join" : "home",
  );
  const [name, setName] = useState(initialName);
  const [botCount, setBotCount] = useState<number>(1);
  const [createBotCount, setCreateBotCount] = useState<number>(0);
  const [code, setCode] = useState(initialJoinCode);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    await onCreateRoom(name.trim(), createBotCount);
  };

  const handleSolo = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    await onPlaySolo(name.trim() || "Player 1", botCount);
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeRoomCode(code);
    if (!name.trim() || cleanCode.length !== 4 || busy) return;
    await onJoinRoom(cleanCode, name.trim());
  };

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-between px-4 py-6 sm:py-10">
      {/* Top Pump Room Brand Bar */}
      <header className="w-full max-w-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {onBackToHub ? (
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-studio-card px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/25 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Games
            </button>
          ) : (
            <>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400">
                <Dices className="w-4 h-4" />
              </span>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                  play.pumproom.democrat
                </p>
                <p className="font-display text-sm font-bold leading-none text-white">
                  The Pump Room
                </p>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {firebaseAvailable ? (
            <button
              type="button"
              onClick={() => onModeChange(mode === "firebase" ? "demo" : "firebase")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                mode === "firebase"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-sky-500/30 bg-sky-500/10 text-sky-300"
              }`}
              title="Toggle between live Firebase lobbies and local Demo Mode"
            >
              {mode === "firebase" ? (
                <>
                  <Wifi className="w-3 h-3" /> Live Sync
                </>
              ) : (
                <>
                  <Sparkles className="w-3 h-3" /> Demo Mode
                </>
              )}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-sky-300">
              <Sparkles className="w-3 h-3" /> Local Demo
            </span>
          )}
        </div>
      </header>

      {/* Center Hero + Actions */}
      <main className="w-full max-w-md my-auto py-8">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2.5 mb-5">
            <DieSvg value={1} size="md" wildOneAccent />
            <DieSvg value={5} size="md" />
            <DieSvg value={6} size="md" />
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
            Liar&apos;s Dice
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-400 max-w-xs mx-auto">
            Hidden cups. Rising bluffs. Play live on your phones around the table.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {view === "home" && (
          <div className="space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onHostOnTv()}
              className="group w-full flex items-center justify-between rounded-2xl bg-amber-500 px-6 py-5 text-left text-slate-950 shadow-glow hover:bg-amber-400 disabled:opacity-50 active:scale-[0.985] transition"
            >
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-slate-900/75">
                  JACKBOX BIG-SCREEN MODE
                </p>
                <p className="font-display text-xl font-bold leading-tight mt-0.5">
                  {busy ? "Launching TV Stage..." : "Host on TV"}
                </p>
                <p className="text-xs font-medium text-slate-900/80 mt-0.5">
                  16:9 TV stage with QR code — everyone plays on their phone
                </p>
              </div>
              <Monitor className="w-7 h-7 shrink-0 transition-transform group-hover:scale-110" />
            </button>

            <button
              type="button"
              onClick={() => setView("join")}
              className="group w-full flex items-center justify-between rounded-2xl border border-white/15 bg-studio-card px-6 py-5 text-left text-white hover:bg-studio-hover hover:border-white/25 active:scale-[0.985] transition"
            >
              <div>
                <p className="font-display text-xl font-bold leading-tight">
                  Join on Phone
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Enter the 4-letter TV room code to open your private dice cup
                </p>
              </div>
              <LogIn className="w-7 h-7 shrink-0 text-amber-400 transition-transform group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => setView("solo")}
              className="group w-full flex items-center justify-between rounded-2xl border border-sky-500/30 bg-sky-500/10 px-6 py-4 text-left text-white hover:bg-sky-500/15 hover:border-sky-400/50 active:scale-[0.985] transition"
            >
              <div>
                <p className="font-display text-lg font-bold leading-tight text-sky-100">
                  Play Solo vs Computer
                </p>
                <p className="text-xs text-sky-200/75 mt-0.5">
                  Add computer opponents to test or practice by yourself
                </p>
              </div>
              <Bot className="w-7 h-7 shrink-0 text-sky-400 transition-transform group-hover:scale-110" />
            </button>

            <button
              type="button"
              onClick={() => setView("create")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-studio-elevated/80 px-4 py-3 text-xs font-medium text-slate-300 hover:border-white/20 hover:text-white transition"
            >
              <PlusCircle className="w-4 h-4 text-amber-400" />
              No TV handy? Host &amp; play directly on phones
            </button>
          </div>
        )}

        {view === "solo" && (
          <form
            onSubmit={handleSolo}
            className="rounded-2xl border border-sky-500/30 bg-studio-card p-5 shadow-studio space-y-4"
          >
            <button
              type="button"
              onClick={() => setView("home")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            <div>
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-sky-400" />
                Play vs Computer
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Start a table with computer players right away — friends can still scan in too.
              </p>
            </div>

            <div>
              <label
                htmlFor="solo-name"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Your Display Name
              </label>
              <input
                id="solo-name"
                type="text"
                maxLength={18}
                autoFocus
                placeholder="Player 1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-studio-elevated px-4 py-3.5 text-base text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/25"
              />
            </div>

            <div>
              <p className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
                Computer Opponents
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setBotCount(count)}
                    className={`rounded-xl border py-2.5 font-mono text-sm font-bold transition ${
                      botCount === count
                        ? "border-sky-400 bg-sky-500/20 text-sky-200"
                        : "border-white/10 bg-studio-elevated text-slate-400 hover:text-white"
                    }`}
                  >
                    {count} {count === 1 ? "CPU" : "CPUs"}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-sky-400 py-4 font-display text-lg font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-40 active:scale-[0.99] transition"
            >
              {busy
                ? "Setting Up Table..."
                : `Open Table vs ${botCount} Computer${botCount === 1 ? "" : "s"}`}
            </button>
          </form>
        )}

        {view === "create" && (
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border border-white/10 bg-studio-card p-5 shadow-studio space-y-4"
          >
            <button
              type="button"
              onClick={() => setView("home")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Host a New Table
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Get a room code &amp; QR for friends, or seat computer players right away.
              </p>
            </div>

            <div>
              <label
                htmlFor="create-name"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Your Display Name
              </label>
              <input
                id="create-name"
                type="text"
                maxLength={18}
                autoFocus
                required
                placeholder="e.g. Captain Bluff"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-studio-elevated px-4 py-3.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <Bot className="w-3.5 h-3.5 text-sky-400" />
                  Computer Players
                </p>
                <span className="text-[11px] text-slate-500">Optional</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[0, 1, 2, 3].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setCreateBotCount(count)}
                    className={`rounded-xl border py-2.5 font-mono text-xs font-bold transition ${
                      createBotCount === count
                        ? "border-sky-400 bg-sky-500/20 text-sky-200"
                        : "border-white/10 bg-studio-elevated text-slate-400 hover:text-white"
                    }`}
                  >
                    {count === 0 ? "None" : `${count} CPU`}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="w-full rounded-xl bg-amber-500 py-4 font-display text-lg font-bold text-slate-950 shadow-glow hover:bg-amber-400 disabled:opacity-40 active:scale-[0.99] transition"
            >
              {busy
                ? "Opening Table..."
                : createBotCount > 0
                  ? `Create Room (+${createBotCount} Computer${createBotCount === 1 ? "" : "s"})`
                  : "Create Room"}
            </button>
          </form>
        )}

        {view === "join" && (
          <form
            onSubmit={handleJoin}
            className="rounded-2xl border border-white/10 bg-studio-card p-5 shadow-studio space-y-4"
          >
            <button
              type="button"
              onClick={() => setView("home")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {initialJoinCode ? `Join Room ${initialJoinCode}` : "Join a Table"}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {initialJoinCode
                  ? "Room code pre-filled from link — just enter your name!"
                  : "Type the 4-letter code shown on the host's screen."}
              </p>
            </div>

            <div>
              <label
                htmlFor="join-code"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Room Code
              </label>
              <input
                id="join-code"
                type="text"
                maxLength={4}
                required
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="PUMP"
                value={code}
                onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-studio-elevated px-4 py-3.5 font-mono text-2xl font-bold tracking-[0.35em] text-center uppercase text-amber-400 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
              />
            </div>

            <div>
              <label
                htmlFor="join-name"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Your Display Name
              </label>
              <input
                id="join-name"
                type="text"
                maxLength={18}
                autoFocus={Boolean(initialJoinCode)}
                required
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-studio-elevated px-4 py-3.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !name.trim() || normalizeRoomCode(code).length !== 4}
              className="w-full rounded-xl bg-amber-500 py-4 font-display text-lg font-bold text-slate-950 shadow-glow hover:bg-amber-400 disabled:opacity-40 active:scale-[0.99] transition"
            >
              {busy ? "Joining..." : "Join Table"}
            </button>
          </form>
        )}
      </main>

      {/* Footer Info */}
      <footer className="w-full max-w-md text-center">
        {mode === "demo" && (
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Running in <span className="text-sky-400">Local Demo Mode</span> — play
            against AI bots or open a second tab to test real-time lobby sync. Add
            Firebase keys in <span className="font-mono text-slate-400">.env.local</span>{" "}
            for live multi-phone play.
          </p>
        )}
      </footer>
    </div>
  );
}
