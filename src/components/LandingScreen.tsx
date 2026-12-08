import { useEffect, useState, type FormEvent } from "react";
import {
  Anchor,
  ArrowLeft,
  Bot,
  Cast,
  Compass,
  LogIn,
  Monitor,
  PlusCircle,
  Sparkles,
  Wifi,
} from "lucide-react";
import { normalizeRoomCode } from "../game/rules";
import type { CastSenderSnapshot } from "../services/cast";
import { DieSvg } from "./DieSvg";

interface LandingScreenProps {
  initialJoinCode: string;
  initialName: string;
  mode: "firebase" | "demo";
  firebaseAvailable: boolean;
  onModeChange: (mode: "firebase" | "demo") => void;
  onHostOnTv: () => Promise<void>;
  onCastToTv?: () => Promise<void>;
  onStopCast?: () => void;
  castState?: CastSenderSnapshot;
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
  onCastToTv,
  onStopCast,
  castState,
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

  useEffect(() => {
    if (initialJoinCode) {
      setCode(initialJoinCode);
      setView("join");
    }
  }, [initialJoinCode]);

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
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2a3833] bg-studio-card/90 px-3 py-1.5 text-xs font-medium text-parchment transition hover:border-amber-400/40 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
              All Games
            </button>
          ) : (
            <>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-400">
                <Anchor className="w-4 h-4" />
              </span>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                  play.pumproom.democrat
                </p>
                <p className="font-display text-sm font-bold leading-none text-parchment">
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
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                  : "border-sky-500/35 bg-sky-500/10 text-sky-300"
              }`}
              title="Toggle between live Firebase lobbies and local Demo Mode"
            >
              {mode === "firebase" ? (
                <>
                  <Wifi className="w-3 h-3" /> Live Seas
                </>
              ) : (
                <>
                  <Sparkles className="w-3 h-3" /> Ghost Deck
                </>
              )}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-sky-300">
              <Sparkles className="w-3 h-3" /> Local Demo
            </span>
          )}
        </div>
      </header>

      {/* Center Hero + Actions */}
      <main className="w-full max-w-md my-auto py-8">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-5">
            <div className="-rotate-6">
              <DieSvg value={1} size="md" wildOneAccent />
            </div>
            <div className="translate-y-[-4px]">
              <DieSvg value={5} size="md" />
            </div>
            <div className="rotate-6">
              <DieSvg value={6} size="md" />
            </div>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-sky-300/80 mb-1.5">
            Cursed Tables of Isla de Muerta
          </p>
          <h1 className="font-pirate text-5xl sm:text-6xl gold-leaf leading-none">
            Liar&apos;s Dice
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-xs mx-auto">
            Cursed bone cups. Whispered bluffs. Wager yer soul around the table.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/45 bg-[#2a0710]/90 px-4 py-3 text-sm text-red-100">
            {error}
          </div>
        )}

        {castState?.isConnected && castState.castRoomCode && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 px-4 py-2.5 text-xs text-sky-100 shadow-[0_0_18px_rgba(45,212,191,0.2)]">
            <span className="inline-flex items-center gap-2 min-w-0">
              <Cast className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="truncate">
                Castin&apos; <strong className="text-amber-300">{castState.castRoomCode}</strong> to{" "}
                {castState.deviceName ?? "Chromecast"}
              </span>
            </span>
            {onStopCast && (
              <button
                type="button"
                onClick={onStopCast}
                className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-sky-200 hover:text-white underline"
              >
                Stop
              </button>
            )}
          </div>
        )}

        {view === "home" && (
          <div className="space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onHostOnTv()}
              className="gold-button group w-full flex items-center justify-between rounded-2xl px-6 py-5 text-left disabled:opacity-50 active:scale-[0.985] transition"
            >
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#3a2004]/85">
                  CAPTAIN&apos;S CABIN · BIG-SCREEN MODE
                </p>
                <p className="font-pirate text-2xl leading-tight mt-0.5 text-[#1c1004]">
                  {busy ? "Raise the Mast..." : "Host on TV"}
                </p>
                <p className="text-xs font-medium text-[#2c1905]/85 mt-0.5">
                  16:9 galleon stage with QR chart — crew plays on their phones
                </p>
              </div>
              <Monitor className="w-7 h-7 shrink-0 text-[#2b1703] transition-transform group-hover:scale-110" />
            </button>

            {firebaseAvailable && castState?.sdkAvailable && onCastToTv && (
              <button
                type="button"
                disabled={busy || castState.isConnecting}
                onClick={() => void onCastToTv()}
                className="driftwood-card group w-full flex items-center justify-between rounded-2xl !border-sky-400/40 px-6 py-4 text-left text-parchment hover:!border-sky-300/70 disabled:opacity-50 active:scale-[0.985] transition"
              >
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300/90">
                    CHROMECAST TO TV
                  </p>
                  <p className="font-display text-lg font-bold leading-tight text-parchment mt-0.5">
                    {castState.isConnecting
                      ? "Connectin' to Chromecast..."
                      : castState.isConnected && castState.deviceName
                        ? `Cast to ${castState.deviceName}`
                        : "Cast to Chromecast"}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Beam the Captain&apos;s Cabin to yer TV and join from phones
                  </p>
                </div>
                <Cast className="w-6 h-6 shrink-0 text-sky-400 transition-transform group-hover:scale-110" />
              </button>
            )}

            {firebaseAvailable && castState?.sdkChecked && !castState.sdkAvailable && (
              <p className="rounded-xl border border-[#25332e] bg-black/25 px-3.5 py-2.5 text-[11px] text-slate-400 leading-relaxed">
                <strong className="text-sky-300">Want to Chromecast from phone?</strong>{" "}
                Works in <strong className="text-parchment">Android Chrome</strong> or{" "}
                <strong className="text-parchment">Desktop Chrome</strong> (iPhone/iPad browsers
                don&apos;t support Chromecast web casting).
              </p>
            )}

            <button
              type="button"
              onClick={() => setView("join")}
              className="driftwood-card group w-full flex items-center justify-between rounded-2xl px-6 py-5 text-left text-parchment hover:border-amber-400/45 active:scale-[0.985] transition"
            >
              <div>
                <p className="font-display text-lg font-bold leading-tight text-parchment">
                  Join on Phone
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Enter the 4-letter ship seal to claim yer secret bone cup
                </p>
              </div>
              <LogIn className="w-6 h-6 shrink-0 text-amber-400 transition-transform group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => setView("solo")}
              className="driftwood-card group w-full flex items-center justify-between rounded-2xl !border-sky-400/40 px-6 py-4 text-left text-parchment hover:!border-sky-300/70 shadow-[0_0_24px_rgba(20,184,166,0.16)] active:scale-[0.985] transition"
            >
              <div>
                <p className="font-display text-lg font-bold leading-tight text-sky-200">
                  Play Solo vs Ghost Crew
                </p>
                <p className="text-xs text-sky-300/75 mt-0.5">
                  Summon cursed computer buccaneers to test yer luck alone
                </p>
              </div>
              <Bot className="w-7 h-7 shrink-0 text-sky-400 transition-transform group-hover:scale-110" />
            </button>

            <button
              type="button"
              onClick={() => setView("create")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#2a3833] bg-studio-elevated/85 px-4 py-3 text-xs font-medium text-slate-300 hover:border-amber-400/40 hover:text-parchment transition"
            >
              <PlusCircle className="w-4 h-4 text-amber-400" />
              No TV handy? Host &amp; play directly on phones
            </button>
          </div>
        )}

        {view === "solo" && (
          <form
            onSubmit={handleSolo}
            className="driftwood-card !border-sky-400/45 rounded-2xl p-5 space-y-4 shadow-[0_0_28px_rgba(20,184,166,0.16)]"
          >
            <button
              type="button"
              onClick={() => setView("home")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-parchment"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            <div>
              <h2 className="font-pirate text-2xl spectral-text flex items-center gap-2">
                <Bot className="w-5 h-5 text-sky-400" />
                Play vs Ghost Crew
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Raise a table with cursed computer sailors — flesh-and-blood mates can still board too.
              </p>
            </div>

            <div>
              <label
                htmlFor="solo-name"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Yer Pirate Handle
              </label>
              <input
                id="solo-name"
                type="text"
                maxLength={18}
                autoFocus
                placeholder="Player 1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#2b3a35] bg-studio-elevated px-4 py-3.5 text-base text-parchment placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/25"
              />
            </div>

            <div>
              <p className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
                Ghost Crew Opponents
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setBotCount(count)}
                    className={`rounded-xl border py-2.5 font-mono text-sm font-bold transition ${
                      botCount === count
                        ? "border-sky-400 bg-sky-500/20 text-sky-200 shadow-[0_0_14px_rgba(45,212,191,0.28)]"
                        : "border-[#25332e] bg-studio-elevated text-slate-400 hover:text-parchment"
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
              className="spot-banner w-full rounded-xl py-4 font-display text-lg font-bold disabled:opacity-40 active:scale-[0.99] transition"
            >
              {busy
                ? "Summonin' the Crew..."
                : `Open Table vs ${botCount} Computer${botCount === 1 ? "" : "s"}`}
            </button>
          </form>
        )}

        {view === "create" && (
          <form
            onSubmit={handleCreate}
            className="driftwood-card rounded-2xl p-5 space-y-4"
          >
            <button
              type="button"
              onClick={() => setView("home")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-parchment"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            <div>
              <h2 className="font-pirate text-2xl gold-leaf">
                Host a New Table
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Mint an Aztec seal &amp; QR chart for yer crew, or seat computer pirates right away.
              </p>
            </div>

            <div>
              <label
                htmlFor="create-name"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Yer Pirate Handle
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
                className="w-full rounded-xl border border-[#2b3a35] bg-studio-elevated px-4 py-3.5 text-base text-parchment placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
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
                        : "border-[#25332e] bg-studio-elevated text-slate-400 hover:text-parchment"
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
              className="gold-button w-full rounded-xl py-4 font-display text-lg font-bold disabled:opacity-40 active:scale-[0.99] transition"
            >
              {busy
                ? "Mintin' Table..."
                : createBotCount > 0
                  ? `Create Room (+${createBotCount} Computer${createBotCount === 1 ? "" : "s"})`
                  : "Create Room"}
            </button>
          </form>
        )}

        {view === "join" && (
          <form
            onSubmit={handleJoin}
            className="driftwood-card rounded-2xl p-5 space-y-4"
          >
            <button
              type="button"
              onClick={() => setView("home")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-parchment"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            <div>
              <h2 className="font-pirate text-2xl gold-leaf flex items-center gap-2">
                <Compass className="w-5 h-5 text-amber-400" />
                {initialJoinCode ? `Board Ship ${initialJoinCode}` : "Board a Table"}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {initialJoinCode
                  ? "Seal code charted from link — give yer name, sailor!"
                  : "Carve the 4-letter seal shown on the Captain's screen."}
              </p>
            </div>

            <div>
              <label
                htmlFor="join-code"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Aztec Seal Code
              </label>
              <input
                id="join-code"
                type="text"
                maxLength={4}
                required
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="ULYD"
                value={code}
                onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
                className="w-full rounded-xl border border-[#3a2d14] bg-studio-elevated px-4 py-3.5 font-display text-2xl font-black tracking-[0.35em] text-center uppercase text-amber-400 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
              />
            </div>

            <div>
              <label
                htmlFor="join-name"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Yer Pirate Handle
              </label>
              <input
                id="join-name"
                type="text"
                maxLength={18}
                autoFocus={Boolean(initialJoinCode)}
                required
                placeholder="Yer name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#2b3a35] bg-studio-elevated px-4 py-3.5 text-base text-parchment placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !name.trim() || normalizeRoomCode(code).length !== 4}
              className="gold-button w-full rounded-xl py-4 font-display text-lg font-bold disabled:opacity-40 active:scale-[0.99] transition"
            >
              {busy ? "Boardin'..." : "Join Table"}
            </button>
          </form>
        )}
      </main>

      {/* Footer Info */}
      <footer className="w-full max-w-md text-center">
        {mode === "demo" && (
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Sailin&apos; in <span className="text-sky-400">Ghost Deck (Demo Mode)</span> — test
            against computer pirates or open a second tab for local sync.
          </p>
        )}
      </footer>
    </div>
  );
}
