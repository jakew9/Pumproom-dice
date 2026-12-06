# The Pump Room Arcade (`play.pumproom.democrat`)

A Jackbox-style split-screen multiplayer game hub for **The Pump Room**, launching with **Liar's Dice** (`/liars-dice`) built with **React + TypeScript + Vite + Tailwind CSS + Firebase (Firestore + Anonymous Auth)**.

## Split-Screen Architecture (TV Stage vs. Phone Controller)

- `/` — **The Pump Room Arcade (Game Hub)**: Pick a game to play or enter a 4-letter room code.
- `/liars-dice?room=CODE&role=tv` (**TV Host Stage**):
  - 16:9 zero-scroll 10-foot UI with Screen Wake Lock (`navigator.wakeLock`) and Web Audio API synthesized SFX (+ mute toggle).
  - Giant room code + scannable QR code, animated Stage Director Banner (`stagePrompt`), facedown player cups, bid trail, and dramatic one-by-one cup reveal animations.
  - Strictly public: never reads or displays any player's private dice until a **Liar!** or **Spot On!** challenge is called.
- `/liars-dice?room=CODE` (**Phone Controller**):
  - Mobile-first portrait controller with haptic feedback (`navigator.vibrate`) and `sessionStorage` reconnect on refresh.
  - Private dice cup with **Tap & Hold to Peek / Shield Dice** toggle, legal-bid-only stepper, disabled **Call Liar!** on the opening turn, and a **VIP Host** drawer for the first player to start the game or skip AFK players.

## Privacy & Firestore Security

- Private dice cups are stored in `/rooms/{roomCode}/privateHands/{uid}` where `firestore.rules` enforces `request.auth.uid == handUid` on reads (neither other players nor the TV can read them during bidding).
- When `roundPhase === 'reveal'`, phones publish their own hand into the public `room.revealedHands` map for the TV stage reveal.
- `firestore.rules` validates turn ownership (`currentTurnUid`), TV/VIP controller actions, and legal Liar's Dice bid increments (both standard and Wild 1s Perudo rules).

## Local Development

```bash
cd /root/pumproom-dice
npm install
npm run dev
```

Without Firebase env vars, the app starts in **Local Demo Mode** (real-time cross-tab sync + AI bots) so you can open a TV tab and Phone Controller tabs side-by-side immediately.

### Tests & Production Build

```bash
npm test
npm run build
```

## Firebase & Cloudflare Pages Setup

1. Create a free Firebase project (Spark tier), enable **Authentication → Anonymous**, and add `play.pumproom.democrat` to **Authentication → Settings → Authorized domains**.
2. Create a Cloud Firestore database and deploy `firestore.rules`.
3. Connect this repo to **Cloudflare Pages** (`Build command: npm run build`, `Output directory: dist`), add the 6 `VITE_FIREBASE_*` environment variables, and attach custom domain `play.pumproom.democrat`. `public/_redirects` handles SPA routing.
