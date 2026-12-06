import { Flame, Megaphone, ShieldAlert, Trophy } from "lucide-react";
import type { StagePrompt } from "../types/game";

interface StageBannerProps {
  prompt: StagePrompt;
  size?: "tv" | "phone";
}

const TONE_STYLES = {
  neutral: {
    shell:
      "border-white/15 bg-studio-card/90 text-white shadow-[0_12px_40px_rgba(0,0,0,0.45)]",
    badge: "bg-white/10 text-slate-200",
    subtext: "text-slate-300",
    Icon: Megaphone,
  },
  hype: {
    shell:
      "border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-amber-500/15 to-sky-500/15 text-amber-50 shadow-[0_0_36px_rgba(245,158,11,0.22)]",
    badge: "bg-amber-400/25 text-amber-200",
    subtext: "text-amber-100/85",
    Icon: Flame,
  },
  danger: {
    shell:
      "border-red-500/60 bg-gradient-to-r from-red-600/25 via-red-500/20 to-amber-500/15 text-red-50 shadow-[0_0_40px_rgba(239,68,68,0.28)]",
    badge: "bg-red-500/30 text-red-100",
    subtext: "text-red-100/85",
    Icon: ShieldAlert,
  },
  winner: {
    shell:
      "border-emerald-400/60 bg-gradient-to-r from-emerald-500/25 via-amber-500/20 to-sky-500/20 text-white shadow-[0_0_44px_rgba(16,185,129,0.26)]",
    badge: "bg-emerald-400/25 text-emerald-100",
    subtext: "text-emerald-100/90",
    Icon: Trophy,
  },
} as const;

export function StageBanner({ prompt, size = "tv" }: StageBannerProps) {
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
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${style.badge}`}
          >
            <Icon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-xs font-bold tracking-wide leading-tight truncate">
              {prompt.headline}
            </p>
            <p className={`text-[11px] truncate ${style.subtext}`}>
              {prompt.subtext}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      key={`${prompt.headline}-${prompt.tone}`}
      className={`w-full rounded-2xl border-2 px-6 py-3.5 transition-all duration-300 animate-die-pop ${style.shell}`}
    >
      <div className="flex items-center justify-center gap-4 text-center">
        <span
          className={`hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.badge}`}
        >
          <Icon className="w-6 h-6" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-2xl lg:text-3xl xl:text-4xl font-bold tracking-tight leading-tight">
            {prompt.headline}
          </h2>
          <p className={`mt-0.5 font-mono text-xs lg:text-sm uppercase tracking-widest ${style.subtext}`}>
            {prompt.subtext}
          </p>
        </div>
      </div>
    </div>
  );
}
