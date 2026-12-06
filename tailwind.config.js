/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        studio: {
          bg: "#080a0f",
          elevated: "#0e121b",
          card: "#121724",
          hover: "#171e2f",
        },
        amber: {
          DEFAULT: "#f59e0b",
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', "system-ui", "sans-serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        studio: "0 24px 64px rgba(0, 0, 0, 0.55)",
        glow: "0 0 28px rgba(245, 158, 11, 0.25)",
        danger: "0 0 28px rgba(239, 68, 68, 0.28)",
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
          "0%": { boxShadow: "0 0 0 0 rgba(245, 158, 11, 0.45)" },
          "70%": { boxShadow: "0 0 0 10px rgba(245, 158, 11, 0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(245, 158, 11, 0)" },
        },
      },
      animation: {
        "dice-shake": "dice-shake 0.55s cubic-bezier(0.36, 0.07, 0.19, 0.97) both",
        "die-pop": "die-pop 0.35s cubic-bezier(0.22, 1, 0.36, 1) both",
        "pulse-ring": "pulse-ring 2s infinite",
      },
    },
  },
  plugins: [],
};
