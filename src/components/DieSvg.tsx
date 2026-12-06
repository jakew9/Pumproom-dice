import type { DieFace } from "../types/game";

interface DieSvgProps {
  value: DieFace;
  size?: "xs" | "sm" | "md" | "lg";
  highlight?: "none" | "exact" | "wild" | "dim";
  wildOneAccent?: boolean;
  shaking?: boolean;
  animatePop?: boolean;
  delayMs?: number;
}

const PIP_POSITIONS: Record<DieFace, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 25],
    [72, 25],
    [28, 50],
    [72, 50],
    [28, 75],
    [72, 75],
  ],
};

const SIZE_MAP = {
  xs: "w-6 h-6",
  sm: "w-9 h-9",
  md: "w-12 h-12",
  lg: "w-14 h-14",
};

export function DieSvg({
  value,
  size = "md",
  highlight = "none",
  wildOneAccent = false,
  shaking = false,
  animatePop = false,
  delayMs = 0,
}: DieSvgProps) {
  const pips = PIP_POSITIONS[value];
  const isWildVisual = value === 1 && (wildOneAccent || highlight === "wild");

  let shellClass =
    "bg-[#171e2f] border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_14px_rgba(0,0,0,0.45)]";
  let pipFill = "#f3f6fc";

  if (highlight === "exact") {
    shellClass =
      "bg-amber-500/20 border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.4)]";
    pipFill = "#fef3c7";
  } else if (highlight === "wild") {
    shellClass =
      "bg-sky-500/20 border-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.4)]";
    pipFill = "#7dd3fc";
  } else if (highlight === "dim") {
    shellClass = "bg-[#0d111a] border-white/5 opacity-35";
    pipFill = "#9aa7bd";
  } else if (isWildVisual) {
    shellClass =
      "bg-amber-500/15 border-amber-400/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_14px_rgba(245,158,11,0.18)]";
    pipFill = "#f59e0b";
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-xl border-2 transition-all duration-200 select-none ${SIZE_MAP[size]} ${shellClass} ${
        shaking ? "animate-dice-shake" : animatePop ? "animate-die-pop" : ""
      }`}
      style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
      aria-label={`Die showing ${value}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full p-[2px]">
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={value === 1 ? 13 : 9.2}
            fill={pipFill}
          />
        ))}
      </svg>
      {highlight === "wild" && (
        <span className="absolute -top-1.5 -right-1.5 rounded-full bg-sky-400 px-1 text-[8px] font-bold uppercase tracking-wider text-slate-950">
          W
        </span>
      )}
    </div>
  );
}

export function HiddenDicePips({ count, max = 5 }: { count: number; max?: number }) {
  const slots = Math.max(count, max);
  return (
    <div className="flex items-center gap-1" aria-label={`${count} dice remaining`}>
      {Array.from({ length: slots }).map((_, idx) => {
        const active = idx < count;
        return (
          <span
            key={idx}
            className={`inline-block h-2.5 w-2.5 rounded-[3px] border transition-colors ${
              active
                ? "bg-amber-400/90 border-amber-300 shadow-[0_0_6px_rgba(245,158,11,0.45)]"
                : "bg-white/5 border-white/10"
            }`}
          />
        );
      })}
    </div>
  );
}
