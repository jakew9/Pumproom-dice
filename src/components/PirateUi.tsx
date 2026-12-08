import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ChallengeType, Room } from "../types/game";

/* ==========================================================================
   Atmospheric backdrops
   ========================================================================== */

const EMBERS = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  delay: `${(i * 1.13) % 9}s`,
  duration: `${8 + ((i * 7) % 6)}s`,
  teal: i % 3 === 0,
}));

export function PirateBackdrop({ variant = "sea" }: { variant?: "sea" | "cabin" }) {
  if (variant === "cabin") {
    return (
      <div className="cabin-backdrop" aria-hidden="true">
        <div className="cabin-lantern left" />
        <div className="cabin-lantern right" />
        <div className="pirate-fog fog-high" />
        <div className="pirate-fog fog-low" />
        <div className="pirate-embers">
          {EMBERS.map((e, i) => (
            <span
              key={i}
              className={e.teal ? "teal" : undefined}
              style={{ left: e.left, animationDelay: e.delay, animationDuration: e.duration }}
            />
          ))}
        </div>
        <div className="pirate-vignette" />
      </div>
    );
  }

  return (
    <div className="pirate-backdrop" aria-hidden="true">
      <div className="pirate-moon" />
      <div className="pirate-fog fog-high" />
      <div className="pirate-fog fog-low" />
      <div className="pirate-vignette" />
    </div>
  );
}

/* ==========================================================================
   Cursed Aztec medallion / wax seal room code badge
   ========================================================================== */

const MEDALLION_SIZES = {
  xs: "h-9 w-9 text-[9px] tracking-[0.03em]",
  sm: "h-12 w-12 text-[11px] tracking-[0.04em]",
  md: "h-20 w-20 text-lg tracking-[0.08em]",
  lg: "h-28 w-28 text-2xl tracking-[0.1em]",
  xl: "h-36 w-36 xl:h-40 xl:w-40 text-3xl xl:text-4xl tracking-[0.1em]",
} as const;

export function RoomMedallion({
  code,
  size = "md",
  label,
}: {
  code: string;
  size?: keyof typeof MEDALLION_SIZES;
  label?: string;
}) {
  return (
    <span
      className={`medallion shrink-0 ${MEDALLION_SIZES[size]}`}
      role="img"
      aria-label={label ?? `Room code ${code}`}
    >
      <span className="medallion-text font-display font-black leading-none">{code}</span>
    </span>
  );
}

/* ==========================================================================
   Skull & crossed-cutlass glyph (inline SVG)
   ========================================================================== */

export function SkullCutlassIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M3 21 L10 14 M21 21 L14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M2.5 19.5 L4.5 21.5 M21.5 19.5 L19.5 21.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M12 2.5 C7.9 2.5 5.5 5.3 5.5 8.6 C5.5 10.7 6.6 12 7.8 12.8 V15 H16.2 V12.8 C17.4 12 18.5 10.7 18.5 8.6 C18.5 5.3 16.1 2.5 12 2.5 Z"
        fill="currentColor"
        fillOpacity="0.9"
      />
      <circle cx="9.4" cy="8.8" r="1.7" fill="#1a0306" />
      <circle cx="14.6" cy="8.8" r="1.7" fill="#1a0306" />
      <path d="M12 10.6 L11.1 12.2 H12.9 Z" fill="#1a0306" />
    </svg>
  );
}

/* ==========================================================================
   Challenge flash: detects a NEW LIAR!/SPOT ON! call (read-only)
   ========================================================================== */

export interface ChallengeFlash {
  key: number;
  type: ChallengeType;
  challengerName: string;
}

export function useChallengeFlash(room: Room | null, durationMs = 1350): ChallengeFlash | null {
  const seenRef = useRef<number | null>(
    room?.roundPhase === "reveal" ? room.challenge?.createdAt ?? null : null,
  );
  const [flash, setFlash] = useState<ChallengeFlash | null>(null);

  const createdAt = room?.roundPhase === "reveal" ? room.challenge?.createdAt ?? null : null;

  useEffect(() => {
    if (!room || createdAt === null || !room.challenge) return;
    if (seenRef.current === createdAt) return;
    seenRef.current = createdAt;
    setFlash({
      key: createdAt,
      type: room.challenge.type,
      challengerName: room.players[room.challenge.challengerUid]?.name ?? "A scallywag",
    });
    const timer = window.setTimeout(() => setFlash(null), durationMs);
    return () => window.clearTimeout(timer);
  }, [createdAt]);

  return flash;
}

/** True briefly whenever a new round begins rolling (drives the cup rattle) */
export function useRoundStartRattle(
  roundPhase: Room["roundPhase"] | undefined,
  roundNumber: number | undefined,
  durationMs = 950,
): boolean {
  const [rattling, setRattling] = useState(false);
  const lastRef = useRef<number | null>(null);

  useEffect(() => {
    if (roundPhase !== "rolling" || roundNumber === undefined || roundNumber < 1) return;
    if (lastRef.current === roundNumber) return;
    lastRef.current = roundNumber;
    setRattling(true);
    const timer = window.setTimeout(() => setRattling(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [roundPhase, roundNumber, durationMs]);

  return rattling;
}

export function ChallengeOverlay({
  flash,
  size = "phone",
}: {
  flash: ChallengeFlash | null;
  size?: "phone" | "tv";
}) {
  if (!flash) return null;
  const isLiar = flash.type === "liar";
  return (
    <div
      key={flash.key}
      className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center pt-16 overflow-hidden"
      aria-live="assertive"
    >
      <div
        className={`absolute inset-0 animate-ghost-flash ${isLiar ? "ghost-flash-liar" : "ghost-flash-spot"}`}
        style={{ animationDuration: "1.35s" }}
      />
      <div
        className="relative text-center px-4 animate-callout-slam"
        style={{ animationDuration: "1.35s" }}
      >
        <p
          className={`font-pirate leading-none ${
            size === "tv" ? "text-[9rem] xl:text-[11rem]" : "text-7xl"
          } ${isLiar ? "callout-text-liar" : "callout-text-spot"}`}
        >
          {isLiar ? "LIAR!" : "SPOT ON!"}
        </p>
        <p
          className={`mt-2 font-display font-bold uppercase tracking-[0.2em] text-parchment ${
            size === "tv" ? "text-2xl" : "text-sm"
          }`}
        >
          {flash.challengerName} {isLiar ? "cries foul!" : "swears it true!"}
        </p>
      </div>
    </div>
  );
}

/** Shakes its children briefly when `active` flips on */
export function ScreenShake({
  active,
  children,
  className = "",
}: {
  active: boolean;
  children: ReactNode;
  className?: string;
}) {
  return <div className={`${className} ${active ? "animate-screen-shake" : ""}`}>{children}</div>;
}

/**
 * Briefly true after a reveal verdict lands (drives the full-screen TV verdict overlay).
 */
export function useTimedFlag(trigger: string | null, durationMs: number): boolean {
  const [on, setOn] = useState(false);
  const lastRef = useRef<string | null>(null);
  useEffect(() => {
    if (!trigger || lastRef.current === trigger) return;
    lastRef.current = trigger;
    setOn(true);
    const timer = window.setTimeout(() => setOn(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [trigger, durationMs]);
  return on;
}

export function VerdictOverlay({
  visible,
  tone,
  headline,
  detail,
  children,
}: {
  visible: boolean;
  tone: "danger" | "spectral";
  headline: string;
  detail: string;
  children?: ReactNode;
}) {
  if (!visible) return null;
  const danger = tone === "danger";
  return (
    <div className="pointer-events-none fixed inset-0 z-[55] flex items-center justify-center overflow-hidden">
      <div
        className={`absolute inset-0 animate-ghost-flash ${danger ? "ghost-flash-liar" : "ghost-flash-spot"}`}
        style={{ animationDuration: "2.8s" }}
      />
      <div className="relative max-w-5xl px-10 text-center animate-die-pop">
        <p className="font-display text-lg font-bold uppercase tracking-[0.4em] text-parchment/80">
          The cups be lifted
        </p>
        <h2
          className={`mt-3 font-pirate text-7xl xl:text-8xl leading-none ${
            danger ? "callout-text-liar" : "callout-text-spot"
          }`}
        >
          {headline}
        </h2>
        <p className="mt-5 font-display text-2xl font-bold text-parchment">{detail}</p>
        {children}
      </div>
    </div>
  );
}
