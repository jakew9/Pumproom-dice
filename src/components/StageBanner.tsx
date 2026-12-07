import { Anchor, Compass, Skull, Trophy } from "lucide-react";
import { piratePrompt } from "../theme/pirateVoice";
import type { StagePrompt } from "../types/game";

interface StageBannerProps {
  prompt: StagePrompt;
  size?: "tv" | "phone";
}

/**
 * Captain's-log plank banner. Prompts arrive from the game engine verbatim
 * and are translated into Flying Dutchman voice at render time only.
 */
const TONE_STYLES = {
  neutral: {
    shell: "driftwood-card border-[#2b3a35] text-parchment",
    badge: "bg-[#1e2926] text-parchment border border-[#3a4a44]",
    headline: "text-parchment",
    subtext: "text-slate-300",
    Icon: Compass,
  },
  hype: {
    shell:
      "driftwood-card !border-amber-500/55 text-amber-50 shadow-[0_0_36px_rgba(217,119,6,0.22)]",
    badge: "bg-amber-500/20 text-amber-300 border border-amber-500/40",
    headline: "gold-leaf",
    subtext: "text-amber-100/85",
    Icon: Anchor,
  },
  danger: {
    shell:
      "!border-[#7f1d1d] text-red-50 shadow-[0_0_40px_rgba(190,18,60,0.35)] bg-[linear-gradient(180deg,rgba(92,10,31,0.92),rgba(40,6,14,0.95))]",
    badge: "bg-[#3b0612] text-red-200 border border-red-500/40",
    headline: "callout-text-liar",
    subtext: "text-red-100/85",
    Icon: Skull,
  },
  winner: {
    shell:
      "driftwood-card !border-sky-400/60 text-white shadow-[0_0_44px_rgba(45,212,191,0.28)]",
    badge: "bg-sky-500/20 text-sky-200 border border-sky-400/50",
    headline: "gold-leaf",
    subtext: "text-sky-100/90",
    Icon: Trophy,
  },
} as const;

export function StageBanner({ prompt: rawPrompt, size = "tv" }: StageBannerProps) {
  const prompt = piratePrompt(rawPrompt);
  const style = TONE_STYLES[prompt.tone] ?? TONE_STYLES.neutral;
  const Icon = style.Icon;

  if (size === "phone") {
    return (
      <div
        key={`${prompt.headline}-${prompt.tone}`}
        className={`rounded-2xl border px-3.5 py-2.5 transition-all duration-300 animate-die-pop ${style.shell}`}
      >
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${style.badge}`}
          >
            <Icon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className={`font-pirate text-base leading-tight truncate ${style.headline}`}>
              {prompt.headline}
            </p>
            <p className={`text-[11px] truncate ${style.subtext}`}>{prompt.subtext}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      key={`${prompt.headline}-${prompt.tone}`}
      className={`w-full rounded-2xl border-2 px-6 py-3 transition-all duration-300 animate-die-pop ${style.shell}`}
    >
      <div className="flex items-center justify-center gap-4 text-center">
        <span
          className={`hidden sm:inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${style.badge}`}
        >
          <Icon className="w-6 h-6" />
        </span>
        <div className="min-w-0">
          <h2
            className={`font-pirate text-3xl lg:text-4xl xl:text-5xl leading-tight ${style.headline}`}
          >
            {prompt.headline}
          </h2>
          <p
            className={`mt-0.5 font-display text-xs lg:text-sm font-bold uppercase tracking-[0.2em] ${style.subtext}`}
          >
            {prompt.subtext}
          </p>
        </div>
      </div>
    </div>
  );
}
