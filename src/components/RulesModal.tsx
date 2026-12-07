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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3"
      onClick={onClose}
    >
      <div
        className="driftwood-card w-full max-w-md rounded-2xl p-5 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-pirate text-2xl gold-leaf">
            The Pirate&apos;s Code · Liar&apos;s Dice
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-parchment"
            aria-label="Close rules"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5 text-sm text-slate-300 leading-relaxed">
          <div className="rounded-xl bg-studio-elevated border border-[#25332e] p-3">
            <p className="font-semibold text-amber-400 mb-1">1. Secret Leather Cups</p>
            <p>
              Every sailor starts with{" "}
              <span className="font-mono text-parchment font-semibold">
                {settings.startingDice} dice
              </span>{" "}
              hidden beneath their cup. Only ye may peek at yer bones until someone
              cries <span className="text-red-400 font-semibold">LIAR!</span>
            </p>
          </div>

          <div className="rounded-xl bg-studio-elevated border border-[#25332e] p-3">
            <p className="font-semibold text-amber-400 mb-1">2. Escalatin&apos; Wagers</p>
            <p>
              On yer turn, wager how many bones of a face lie{" "}
              <span className="text-parchment font-medium">across the entire table</span>{" "}
              (e.g., &ldquo;Four 5s&rdquo;). Each wager must raise the quantity, or
              keep the same quantity with a higher face.
            </p>
          </div>

          {settings.wildOnes && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-400/35 p-3">
              <p className="font-semibold text-sky-300 mb-1">
                ★ Cursed Ones — Wild (Active)
              </p>
              <p>
                <span className="text-parchment font-medium">1s count as any face</span>{" "}
                when wagerin&apos; on 2–6. To switch yer wager to 1s, stake at least{" "}
                <span className="font-mono text-parchment">half</span> the current
                quantity (rounded up). To switch back from 1s to 2–6, stake at least{" "}
                <span className="font-mono text-parchment">double + 1</span>.
              </p>
            </div>
          )}

          <div className="rounded-xl bg-[#2a0710]/60 border border-red-500/35 p-3">
            <p className="font-semibold text-red-400 mb-1">3. Cry LIAR!</p>
            <p>
              Smell bilge water on the last wager? Strike{" "}
              <span className="font-semibold text-red-400">Call Liar!</span> Every
              cup is lifted:
            </p>
            <ul className="mt-1.5 space-y-1 list-disc list-inside text-slate-300">
              <li>
                If the true count be <span className="text-parchment">less</span> than
                the wager, the wagerer forfeits 1 bone.
              </li>
              <li>
                If the true count be <span className="text-parchment">at least</span>{" "}
                the wager, the accuser forfeits 1 bone.
              </li>
            </ul>
          </div>

          {settings.allowSpotOn && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-400/35 p-3">
              <p className="font-semibold text-sky-300 mb-1">
                ◎ Spot On! (Active)
              </p>
              <p>
                Swear the last wager matches the{" "}
                <span className="text-parchment font-medium">exact</span> count on deck?
                Call <span className="text-sky-300 font-semibold">Spot On</span>!
                If exact, ye claw back +1 bone (or the rest o&apos; the crew each lose 1
                if yer cup be full). If off by even one, ye forfeit 1 bone.
              </p>
            </div>
          )}

          <p className="text-xs text-slate-400 pt-1">
            Lose all yer bones and ye join the Dutchman&apos;s crew. Last sailor with
            dice beneath their cup claims the gold!
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="gold-button mt-5 w-full rounded-xl py-3 font-display font-bold active:scale-[0.99] transition"
        >
          Aye, Captain
        </button>
      </div>
    </div>
  );
}
