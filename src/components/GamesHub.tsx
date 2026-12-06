import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Dices,
  Gamepad2,
  Hash,
  Sparkles,
  Users,
  Wifi,
} from "lucide-react";
import { GAME_CATALOG } from "../data/games";
import { normalizeRoomCode } from "../game/rules";
import { DieSvg } from "./DieSvg";

interface GamesHubProps {
  firebaseAvailable: boolean;
  onPlayLiarsDice: (prefillRoomCode?: string) => void;
}

export function GamesHub({
  firebaseAvailable,
  onPlayLiarsDice,
}: GamesHubProps) {
  const [quickCode, setQuickCode] = useState("");
  const cleanCode = normalizeRoomCode(quickCode);

  const handleQuickJoin = (e: FormEvent) => {
    e.preventDefault();
    if (cleanCode.length !== 4) return;
    onPlayLiarsDice(cleanCode);
  };

  const liarsDice = GAME_CATALOG[0];

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col">
      {/* Top Navigation */}
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shadow-glow">
            <Gamepad2 className="w-5 h-5" />
          </span>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-400/90">
              play.pumproom.democrat
            </p>
            <p className="font-display text-base font-bold leading-tight text-white">
              The Pump Room Arcade
            </p>
          </div>
        </div>

        <a
          href="https://pumproom.democrat"
          className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-studio-card px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-white/25 hover:text-white"
        >
          pumproom.democrat
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
        </a>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-4xl mx-auto flex-1 px-4 sm:px-6 py-8 sm:py-12">
        {/* Hero */}
        <section className="max-w-2xl mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-studio-card/80 px-3 py-1 mb-4">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">
              {firebaseAvailable
                ? "Live Phone Lobbies Online"
                : "Instant Play · Demo & Bots Ready"}
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
            Pick a game, deal the phones in.
          </h1>
          <p className="mt-3 text-base text-slate-400 leading-relaxed">
            Multiplayer tabletop and party games built for The Pump Room. Tap a
            game below to host a room or scan a friend&apos;s QR code — no
            downloads or accounts needed.
          </p>
        </section>

        {/* Game Cards Grid */}
        <section
          aria-label="Available Games"
          className="grid grid-cols-1 md:grid-cols-2 gap-5"
        >
          {/* Featured Live Game Card: Liar's Dice */}
          <article className="group relative flex flex-col justify-between rounded-3xl border border-amber-500/30 bg-studio-card/95 p-5 sm:p-6 shadow-studio transition hover:border-amber-400/60 hover:bg-studio-hover/80">
            <div>
              {/* Card Header Row */}
              <div className="flex items-center justify-between gap-2 mb-5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Play Now
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-400">
                  <Users className="w-3.5 h-3.5 text-amber-400" />
                  {liarsDice.players}
                </span>
              </div>

              {/* Tactile Dice Stage */}
              <button
                type="button"
                onClick={() => onPlayLiarsDice()}
                className="w-full mb-5 rounded-2xl border border-white/10 bg-studio-elevated/90 px-4 py-7 flex flex-col items-center justify-center gap-3 transition group-hover:border-amber-500/30 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
                aria-label="Open Liar's Dice"
              >
                <div className="flex items-center justify-center gap-3 transition-transform duration-300 group-hover:scale-105">
                  <DieSvg value={1} size="lg" wildOneAccent />
                  <DieSvg value={5} size="lg" />
                  <DieSvg value={6} size="lg" />
                </div>
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-400">
                  Tap to open table
                </span>
              </button>

              {/* Title & Description */}
              <div className="flex items-center gap-2">
                <Dices className="w-5 h-5 text-amber-400 shrink-0" />
                <h2 className="font-display text-2xl font-bold text-white">
                  {liarsDice.title}
                </h2>
              </div>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                {liarsDice.tagline}
              </p>

              {/* Feature Tags */}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {liarsDice.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-white/10 bg-studio-elevated px-2.5 py-1 font-mono text-[11px] text-slate-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Play CTA + Quick Join */}
            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() => onPlayLiarsDice()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3.5 font-display text-base font-bold text-studio-bg shadow-glow transition hover:bg-amber-400 active:scale-[0.99]"
              >
                Play Liar&apos;s Dice
                <ArrowRight className="w-4 h-4" />
              </button>

              <form
                onSubmit={handleQuickJoin}
                className="flex items-center gap-2 rounded-2xl border border-white/10 bg-studio-elevated/80 p-1.5 pl-3"
              >
                <Hash className="w-4 h-4 text-slate-500 shrink-0" />
                <input
                  type="text"
                  value={quickCode}
                  onChange={(e) =>
                    setQuickCode(normalizeRoomCode(e.target.value))
                  }
                  placeholder="Room code (e.g. PUMP)"
                  maxLength={4}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="4-letter Liar's Dice room code"
                  className="w-full min-w-0 bg-transparent font-mono text-sm uppercase tracking-widest text-white placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={cleanCode.length !== 4}
                  className="shrink-0 rounded-xl bg-white/10 px-3.5 py-2 font-mono text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Join
                </button>
              </form>
            </div>
          </article>

          {/* Future Workbench Slot */}
          <article className="flex flex-col justify-between rounded-3xl border border-dashed border-white/15 bg-studio-card/45 p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between gap-2 mb-5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-sky-300">
                  <Sparkles className="w-3 h-3" />
                  On the Bench
                </span>
              </div>

              <div className="rounded-2xl border border-white/5 bg-studio-elevated/50 px-4 py-9 text-center mb-5">
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-slate-500">
                  Next Game Slot
                </p>
                <p className="mt-2 font-display text-xl font-bold text-slate-300">
                  More Pump Room Games Coming Soon
                </p>
              </div>

              <p className="text-sm text-slate-400 leading-relaxed">
                This hub is ready to grow. Future couch &amp; phone games — like
                Farkle, trivia nights, or party bluffers — will drop right into
                this lineup alongside Liar&apos;s Dice.
              </p>
            </div>

            <div className="mt-6 flex items-center gap-2 rounded-2xl border border-white/5 bg-studio-elevated/60 px-4 py-3 text-xs text-slate-400">
              <Wifi className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                Each game opens on its own shareable link so friends can jump
                straight into your lobby.
              </span>
            </div>
          </article>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="font-mono">play.pumproom.democrat</span>
        <a
          href="https://pumproom.democrat"
          className="hover:text-slate-300 transition"
        >
          Back to The Pump Room
        </a>
      </footer>
    </div>
  );
}
