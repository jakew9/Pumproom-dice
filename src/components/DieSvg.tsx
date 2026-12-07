import { useId } from "react";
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
    [29, 29],
    [71, 71],
  ],
  3: [
    [29, 29],
    [50, 50],
    [71, 71],
  ],
  4: [
    [29, 29],
    [71, 29],
    [29, 71],
    [71, 71],
  ],
  5: [
    [29, 29],
    [71, 29],
    [50, 50],
    [29, 71],
    [71, 71],
  ],
  6: [
    [29, 26],
    [71, 26],
    [29, 50],
    [71, 50],
    [29, 74],
    [71, 74],
  ],
};

const SIZE_MAP = {
  xs: "w-6 h-6",
  sm: "w-9 h-9",
  md: "w-12 h-12",
  lg: "w-14 h-14",
};

/** Deterministic little chips/cracks per face so dice look hand-carved & weathered */
const WEATHER_MARKS: Record<DieFace, string> = {
  1: "M14 22 l5 3 M84 70 l-4 6",
  2: "M80 16 l-3 6 l3 3 M18 82 l6 -2",
  3: "M12 60 l6 2 M86 30 l-5 4",
  4: "M50 10 l2 5 M88 84 l-6 -2",
  5: "M12 40 l5 -1 M60 90 l2 -5",
  6: "M86 12 l-4 5 M14 88 l5 -4",
};

/**
 * Aged ivory / bone die (inline SVG). The Ace (1) carries a cursed Aztec skull
 * emblem — glowing spectral teal when 1s are wild — so players remember 1s are wild.
 */
export function DieSvg({
  value,
  size = "md",
  highlight = "none",
  wildOneAccent = false,
  shaking = false,
  animatePop = false,
  delayMs = 0,
}: DieSvgProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const pips = PIP_POSITIONS[value];
  const isAce = value === 1;
  const isWildVisual = isAce && (wildOneAccent || highlight === "wild");

  let glowFilter = "drop-shadow(0 3px 4px rgba(0,0,0,0.55))";
  let wrapperExtra = "";
  if (highlight === "exact") {
    glowFilter =
      "drop-shadow(0 0 6px rgba(251,191,36,0.85)) drop-shadow(0 0 14px rgba(217,119,6,0.55))";
  } else if (highlight === "wild") {
    glowFilter =
      "drop-shadow(0 0 6px rgba(45,212,191,0.9)) drop-shadow(0 0 14px rgba(20,184,166,0.6))";
  } else if (highlight === "dim") {
    wrapperExtra = "opacity-35 grayscale-[0.6]";
  } else if (isWildVisual) {
    glowFilter =
      "drop-shadow(0 0 5px rgba(45,212,191,0.65)) drop-shadow(0 3px 4px rgba(0,0,0,0.55))";
  }

  const inkColor = highlight === "dim" ? "#6b5a40" : "#24170b";
  const edgeStroke =
    highlight === "exact" ? "#d97706" : highlight === "wild" ? "#14b8a6" : "#8a7653";
  const emblemGlow = isWildVisual ? "#2dd4bf" : "#d97706";

  return (
    <div
      className={`relative inline-flex items-center justify-center transition-all duration-200 select-none ${SIZE_MAP[size]} ${wrapperExtra} ${
        shaking ? "animate-dice-shake" : animatePop ? "animate-die-pop" : ""
      }`}
      style={{
        filter: glowFilter,
        ...(delayMs > 0 ? { animationDelay: `${delayMs}ms` } : {}),
      }}
      aria-label={`Die showing ${value}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id={`bone-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fbf6ea" />
            <stop offset="45%" stopColor="#f3ead8" />
            <stop offset="100%" stopColor="#d6c49c" />
          </linearGradient>
          <radialGradient id={`stain-${uid}`} cx="0.7" cy="0.75" r="0.6">
            <stop offset="0%" stopColor="#a8875a" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#a8875a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`emblem-${uid}`} cx="0.5" cy="0.4" r="0.6">
            <stop offset="0%" stopColor={isWildVisual ? "#99f6e4" : "#fde68a"} />
            <stop offset="55%" stopColor={emblemGlow} />
            <stop offset="100%" stopColor={isWildVisual ? "#0f766e" : "#7c4a03"} />
          </radialGradient>
        </defs>

        {/* Carved bone body */}
        <rect
          x="5"
          y="5"
          width="90"
          height="90"
          rx="21"
          fill={`url(#bone-${uid})`}
          stroke={edgeStroke}
          strokeWidth={highlight === "exact" || highlight === "wild" ? 4 : 2.5}
        />
        <rect x="5" y="5" width="90" height="90" rx="21" fill={`url(#stain-${uid})`} />
        {/* Inner bevel */}
        <rect
          x="11"
          y="11"
          width="78"
          height="78"
          rx="16"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        {/* Weathered chips & hairline cracks */}
        <path
          d={WEATHER_MARKS[value]}
          stroke="#7a6443"
          strokeOpacity="0.55"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />

        {isAce ? (
          /* Cursed Aztec skull medallion */
          <g>
            <circle cx="50" cy="50" r="27" fill={`url(#emblem-${uid})`} />
            <circle
              cx="50"
              cy="50"
              r="27"
              fill="none"
              stroke={inkColor}
              strokeWidth="2.2"
              strokeDasharray="3 3.2"
              opacity="0.75"
            />
            {/* Cranium */}
            <path
              d="M50 31 C38 31 32 39 32 48 C32 54 35 57 38 59 L38 65 L62 65 L62 59 C65 57 68 54 68 48 C68 39 62 31 50 31 Z"
              fill={inkColor}
              opacity="0.92"
            />
            {/* Eye sockets glow */}
            <ellipse cx="42.5" cy="48" rx="5" ry="5.6" fill={isWildVisual ? "#5eead4" : "#fbbf24"} />
            <ellipse cx="57.5" cy="48" rx="5" ry="5.6" fill={isWildVisual ? "#5eead4" : "#fbbf24"} />
            {/* Nose */}
            <path d="M50 53 L47.5 58 L52.5 58 Z" fill={isWildVisual ? "#5eead4" : "#fbbf24"} opacity="0.85" />
            {/* Teeth */}
            <path
              d="M42 61 V65 M46 61 V65 M50 61 V65 M54 61 V65 M58 61 V65"
              stroke={isWildVisual ? "#5eead4" : "#fbbf24"}
              strokeWidth="1.6"
              opacity="0.85"
            />
          </g>
        ) : (
          pips.map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy} r={9.4} fill={inkColor} />
              <circle cx={cx - 2.4} cy={cy - 2.6} r={2.4} fill="#ffffff" opacity="0.18" />
            </g>
          ))
        )}
      </svg>

      {highlight === "wild" && (
        <span className="absolute -top-1.5 -right-1.5 rounded-full border border-teal-200/70 bg-[#0f3a35] px-1 text-[8px] font-bold uppercase tracking-wider text-[#5eead4] shadow-spectral">
          ★
        </span>
      )}
    </div>
  );
}

/**
 * Public facedown dice indicator rendered as small stacked bone dice.
 * Never reveals any private face values.
 */
export function HiddenDicePips({
  count,
  max = 5,
  size = "sm",
}: {
  count: number;
  max?: number;
  size?: "sm" | "lg";
}) {
  const slots = Math.max(count, max);
  const dim = size === "lg" ? "h-5 w-5" : "h-3.5 w-3.5";
  const overlap = size === "lg" ? "-ml-1.5" : "-ml-1";
  return (
    <div className="flex items-center pl-1" aria-label={`${count} dice remaining`}>
      {Array.from({ length: slots }).map((_, idx) => {
        const active = idx < count;
        const tilt = idx % 2 === 0 ? "-rotate-6" : "rotate-6";
        return (
          <svg
            key={idx}
            viewBox="0 0 20 20"
            className={`${dim} ${idx === 0 ? "" : overlap} ${tilt} shrink-0 transition-opacity`}
            style={{
              filter: active ? "drop-shadow(0 1px 1.5px rgba(0,0,0,0.6))" : undefined,
              opacity: active ? 1 : 0.22,
            }}
            aria-hidden="true"
          >
            <rect
              x="1.5"
              y="1.5"
              width="17"
              height="17"
              rx="4.5"
              fill={active ? "#f3ead8" : "transparent"}
              stroke={active ? "#8a7653" : "#a39a84"}
              strokeWidth="1.3"
              strokeDasharray={active ? undefined : "2 1.6"}
            />
            {active && <circle cx="10" cy="10" r="2.6" fill="#24170b" />}
          </svg>
        );
      })}
    </div>
  );
}
