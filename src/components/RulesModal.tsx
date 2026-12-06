import { X } from "lucide-react";
import type { GameSettings } from "../types/game";

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  settings: GameSettings;
}

export function RulesModal({ open, onClose, settings }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/10 bg-studio-card p-5 shadow-studio max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-bold text-white">
            How to Play Liar&apos;s Dice
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
            aria-label="Close rules"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5 text-sm text-slate-300 leading-relaxed">
          <div className="rounded-xl bg-studio-elevated border border-white/5 p-3">
            <p className="font-semibold text-amber-400 mb-1">1. Secret Cups</p>
            <p>
              Everyone starts with{" "}
              <span className="font-mono text-white font-semibold">
                {settings.startingDice} dice
              </span>{" "}
              hidden under their own cup. Only you can see your dice until someone
              calls <span className="text-red-400 font-semibold">LIAR!</span>
            </p>
          </div>

          <div className="rounded-xl bg-studio-elevated border border-white/5 p-3">
            <p className="font-semibold text-amber-400 mb-1">2. Escalating Bids</p>
            <p>
              On your turn, bid on how many dice of a face exist{" "}
              <span className="text-white font-medium">across the entire table</span>{" "}
              (e.g., &ldquo;Four 5s&rdquo;). Each bid must raise the quantity, or
              keep the same quantity with a higher face.
            </p>
          </div>

          {settings.wildOnes && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3">
              <p className="font-semibold text-amber-300 mb-1">
                ★ Wild Ones (Active)
              </p>
              <p>
                <span className="text-white font-medium">1s count as any face</span>{" "}
                when bidding on 2–6. To switch your bid to 1s, bid at least{" "}
                <span className="font-mono text-white">half</span> the current
                quantity (rounded up). To switch back from 1s to 2–6, bid at least{" "}
                <span className="font-mono text-white">double + 1</span>.
              </p>
            </div>
          )}

          <div className="rounded-xl bg-studio-elevated border border-white/5 p-3">
            <p className="font-semibold text-red-400 mb-1">3. Call LIAR!</p>
            <p>
              Think the last bid is a bluff? Tap{" "}
              <span className="font-semibold text-red-400">Call LIAR!</span> Every
              cup is revealed:
            </p>
            <ul className="mt-1.5 space-y-1 list-disc list-inside text-slate-300">
              <li>
                If the real count is <span className="text-white">less</span> than
                the bid, the bidder loses 1 die.
              </li>
              <li>
                If the real count is <span className="text-white">at least</span>{" "}
                the bid, the challenger loses 1 die.
              </li>
            </ul>
          </div>

          {settings.allowSpotOn && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-3">
              <p className="font-semibold text-sky-300 mb-1">
                ◎ Spot On! (Active)
              </p>
              <p>
                Think the last bid is the{" "}
                <span className="text-white font-medium">exact</span> count on the
                table? Call <span className="text-sky-300 font-semibold">Spot On</span>!
                If exact, you win +1 die back (or everyone else loses 1 die if you
                already have max dice). If off by even one, you lose 1 die.
              </p>
            </div>
          )}

          <p className="text-xs text-slate-400 pt-1">
            Lose all your dice and you&apos;re out. Last player with dice under
            their cup wins the match!
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-amber-500 py-3 font-display font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.99] transition"
        >
          Got It
        </button>
      </div>
    </div>
  );
}
