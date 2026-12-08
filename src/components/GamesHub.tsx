import { useState, type FormEvent } from "react";
import { ArrowRight, ArrowUpRight, Hash } from "lucide-react";
import { normalizeRoomCode } from "../game/rules";
import { DieSvg } from "./DieSvg";

interface GamesHubProps {
  firebaseAvailable: boolean;
  onPlayLiarsDice: (prefillRoomCode?: string) => void;
}

export function GamesHub({ onPlayLiarsDice }: GamesHubProps) {
  const [quickCode, setQuickCode] = useState("");
  const cleanCode = normalizeRoomCode(quickCode);

  const handleQuickJoin = (e: FormEvent) => {
    e.preventDefault();
    if (cleanCode.length !== 4) return;
    onPlayLiarsDice(cleanCode);
  };

  return (
    <div className="relative z-10 min-h-[100dvh] flex flex-col">

      {/* Top Bar */}
      <header className="relative z-10 w-full max-w-md mx-auto px-4 pt-5 flex items-center justify-between gap-3">
        <span className="font-display text-sm font-bold text-parchment">
          The Pump Room
        </span>
        <a
          href="https://pumproom.democrat"
          className="inline-flex items-center gap-1 rounded-xl border border-[#2a3833] bg-studio-card/90 px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-amber-400/40 hover:text-parchment"
        >
          pumproom.democrat
          <ArrowUpRight className="w-3.5 h-3.5 text-amber-400" />
        </a>
      </header>

      {/* Main Content */}
      <main className="relative z-10 w-full max-w-md mx-auto flex-1 flex flex-col justify-center px-4 py-8">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-5">
            <div className="-rotate-6">
              <DieSvg value={1} size="lg" wildOneAccent />
            </div>
            <div className="-translate-y-1">
              <DieSvg value={5} size="lg" />
            </div>
            <div className="rotate-6">
              <DieSvg value={6} size="lg" />
            </div>
          </div>
          <h1 className="font-pirate text-5xl sm:text-6xl gold-leaf leading-none">
            Liar&apos;s Dice
          </h1>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => onPlayLiarsDice()}
            className="gold-button w-full inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-4 font-pirate text-2xl active:scale-[0.99] transition"
          >
            Play Liar&apos;s Dice
            <ArrowRight className="w-5 h-5" />
          </button>

          <form
            onSubmit={handleQuickJoin}
            className="driftwood-card flex items-center gap-2 rounded-2xl p-1.5 pl-3.5"
          >
            <Hash className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={quickCode}
              onChange={(e) => setQuickCode(normalizeRoomCode(e.target.value))}
              placeholder="Room code"
              maxLength={4}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              aria-label="4-letter Liar's Dice room code"
              className="w-full min-w-0 bg-transparent font-mono text-sm uppercase tracking-widest text-parchment placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={cleanCode.length !== 4}
              className="shrink-0 rounded-xl border border-amber-500/35 bg-amber-500/15 px-4 py-2 font-mono text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Join
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
