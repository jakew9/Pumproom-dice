/**
 * Theme tokens are backed by CSS variables (see src/index.css) so the
 * shared arcade hub keeps its original studio palette, while /liars-dice
 * swaps to the Haunted Pirate palette via the `.theme-pirate` class.
 */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

const scale = (family, shades) =>
  Object.fromEntries(shades.map((s) => [s, v(`${family}-${s}`)]));

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        studio: {
          bg: v("studio-bg"),
          elevated: v("studio-elevated"),
          card: v("studio-card"),
          hover: v("studio-hover"),
        },
        amber: {
          DEFAULT: v("amber-500"),
          ...scale("amber", [50, 100, 200, 300, 400, 500]),
        },
        sky: scale("sky", [100, 200, 300, 400, 500]),
        slate: scale("slate", [200, 300, 400, 500, 600, 900, 950]),
        emerald: scale("emerald", [100, 300, 400, 500]),
        // Explicit pirate palette (always available)
        abyss: "#060b0a",
        spectral: { DEFAULT: "#14b8a6", glow: "#2dd4bf" },
        aztec: { DEFAULT: "#d97706", bright: "#fbbf24" },
        parchment: { DEFAULT: "#e7dcc6", dark: "#c9b892" },
        driftwood: "#1e2926",
        bone: "#f3ead8",
        crimson: { DEFAULT: "#9f1239", deep: "#5c0a1f", rust: "#7c2d12" },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        pirate: ["var(--font-pirate)", "Georgia", "serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        studio: "0 24px 64px rgba(0, 0, 0, 0.55)",
        glow: "0 0 28px rgb(var(--glow-rgb) / 0.28)",
        danger: "0 0 28px rgba(190, 18, 60, 0.32)",
        spectral: "0 0 22px rgba(45, 212, 191, 0.45)",
      },
      keyframes: {
        "dice-shake": {
          "0%, 100%": { transform: "translate3d(0, 0, 0) rotate(0deg)" },
          "15%": { transform: "translate3d(-4px, -3px, 0) rotate(-10deg) scale(1.06)" },
          "30%": { transform: "translate3d(5px, 2px, 0) rotate(12deg) scale(0.96)" },
          "45%": { transform: "translate3d(-5px, 3px, 0) rotate(-14deg) scale(1.08)" },
          "60%": { transform: "translate3d(4px, -4px, 0) rotate(10deg) scale(0.98)" },
          "75%": { transform: "translate3d(-3px, 2px, 0) rotate(-6deg) scale(1.03)" },
        },
        "die-pop": {
          "0%": { opacity: "0", transform: "scale(0.65) translateY(8px) rotate(-12deg)" },
          "70%": { opacity: "1", transform: "scale(1.08) translateY(-2px) rotate(3deg)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0) rotate(0deg)" },
        },
        "pulse-ring": {
          "0%": { boxShadow: "0 0 0 0 rgb(var(--glow-rgb) / 0.45)" },
          "70%": { boxShadow: "0 0 0 10px rgb(var(--glow-rgb) / 0)" },
          "100%": { boxShadow: "0 0 0 0 rgb(var(--glow-rgb) / 0)" },
        },
        "cup-rattle": {
          "0%, 100%": { transform: "rotate(0deg) translateY(0)" },
          "10%": { transform: "rotate(-7deg) translateY(-2px)" },
          "22%": { transform: "rotate(6deg) translateY(1px)" },
          "34%": { transform: "rotate(-5deg) translateY(-1px)" },
          "46%": { transform: "rotate(4deg)" },
          "58%": { transform: "rotate(-3deg)" },
          "70%": { transform: "rotate(2deg)" },
          "82%": { transform: "rotate(-1deg)" },
        },
        "spectral-glow": {
          "0%, 100%": {
            boxShadow:
              "0 0 0 1px rgba(45,212,191,0.55), 0 0 14px rgba(45,212,191,0.35), inset 0 0 12px rgba(20,184,166,0.15)",
          },
          "50%": {
            boxShadow:
              "0 0 0 1px rgba(94,234,212,0.9), 0 0 28px rgba(45,212,191,0.6), inset 0 0 18px rgba(20,184,166,0.28)",
          },
        },
        "liar-pulse": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(190,18,60,0.55), 0 6px 18px rgba(0,0,0,0.5)" },
          "50%": { boxShadow: "0 0 0 6px rgba(190,18,60,0), 0 0 26px rgba(190,18,60,0.55)" },
        },
        "screen-shake": {
          "0%, 100%": { transform: "translate3d(0,0,0)" },
          "10%": { transform: "translate3d(-10px, 4px, 0) rotate(-0.4deg)" },
          "20%": { transform: "translate3d(9px, -5px, 0) rotate(0.4deg)" },
          "30%": { transform: "translate3d(-8px, 3px, 0)" },
          "40%": { transform: "translate3d(7px, -2px, 0)" },
          "55%": { transform: "translate3d(-5px, 2px, 0)" },
          "70%": { transform: "translate3d(3px, -1px, 0)" },
          "85%": { transform: "translate3d(-1px, 1px, 0)" },
        },
        "ghost-flash": {
          "0%": { opacity: "0" },
          "8%": { opacity: "1" },
          "55%": { opacity: "0.85" },
          "100%": { opacity: "0" },
        },
        "callout-slam": {
          "0%": { opacity: "0", transform: "scale(2.4) rotate(-6deg)", filter: "blur(8px)" },
          "18%": { opacity: "1", transform: "scale(0.94) rotate(-3deg)", filter: "blur(0)" },
          "28%": { transform: "scale(1.04) rotate(-3deg)" },
          "80%": { opacity: "1", transform: "scale(1) rotate(-3deg)" },
          "100%": { opacity: "0", transform: "scale(1.08) rotate(-3deg)", filter: "blur(4px)" },
        },
        "lantern-flicker": {
          "0%, 100%": { opacity: "0.85" },
          "20%": { opacity: "0.7" },
          "22%": { opacity: "0.95" },
          "60%": { opacity: "0.78" },
          "62%": { opacity: "1" },
        },
      },
      animation: {
        "dice-shake": "dice-shake 0.55s cubic-bezier(0.36, 0.07, 0.19, 0.97) both",
        "die-pop": "die-pop 0.35s cubic-bezier(0.22, 1, 0.36, 1) both",
        "pulse-ring": "pulse-ring 2s infinite",
        "cup-rattle": "cup-rattle 0.9s cubic-bezier(0.36, 0.07, 0.19, 0.97) both",
        "spectral-glow": "spectral-glow 2.4s ease-in-out infinite",
        "liar-pulse": "liar-pulse 1.8s ease-in-out infinite",
        "screen-shake": "screen-shake 0.7s cubic-bezier(0.36, 0.07, 0.19, 0.97) both",
        "ghost-flash": "ghost-flash 1.6s ease-out both",
        "callout-slam": "callout-slam 1.9s cubic-bezier(0.22, 1, 0.36, 1) both",
        "lantern-flicker": "lantern-flicker 4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
