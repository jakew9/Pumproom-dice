import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Bot,
  Check,
  Copy,
  Crown,
  HelpCircle,
  LogOut,
  Monitor,
  Play,
  QrCode,
  Share2,
  UserX,
  Users,
} from "lucide-react";
import { isRoomController } from "../game/rules";
import type { GameSettings, Room } from "../types/game";

interface LobbyScreenProps {
  room: Room;
  uid: string;
  mode: "firebase" | "demo";
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onKickPlayer: (targetUid: string) => Promise<void>;
  onUpdateSettings: (settings: GameSettings) => Promise<void>;
  onAddBot?: () => Promise<void>;
  onOpenRules: () => void;
  busy: boolean;
}

export function LobbyScreen({
  room,
  uid,
  mode,
  onStartGame,
  onLeaveRoom,
  onKickPlayer,
  onUpdateSettings,
  onAddBot,
  onOpenRules,
  busy,
}: LobbyScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQr, setShowQr] = useState(!room.tvHostUid);

  const isHost = isRoomController(room, uid);
  const players = room.turnOrder
    .map((id) => room.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/liars-dice?room=${room.roomCode}`
      : `/liars-dice?room=${room.roomCode}`;

  const tvUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/liars-dice?room=${room.roomCode}&role=tv`
      : `/liars-dice?room=${room.roomCode}&role=tv`;

  const copyText = async (text: string, which: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback
    }
    if (which === "code") {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Join Liar's Dice · Room ${room.roomCode}`,
          text: `Tap to join my Liar's Dice table (Code: ${room.roomCode})`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await copyText(shareUrl, "link");
  };

  const canStart = isHost && players.length >= 2 && !busy;

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col max-w-md mx-auto px-4 pt-4 pb-28">
      {/* Top Bar */}
      <header className="flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={onLeaveRoom}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-studio-card px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:border-white/20"
        >
          <LogOut className="w-3.5 h-3.5" /> Leave
        </button>

        <span className="font-mono text-[11px] uppercase tracking-widest text-slate-400">
          {mode === "demo" ? "Demo Lobby" : "Live Lobby"}
        </span>

        <button
          type="button"
          onClick={onOpenRules}
          className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-studio-card px-3 py-2 text-xs font-medium text-slate-300 hover:text-white"
        >
          <HelpCircle className="w-3.5 h-3.5 text-amber-400" /> Rules
        </button>
      </header>

      {/* Room Code + QR Card */}
      <section className="rounded-2xl border border-white/10 bg-studio-card p-5 shadow-studio mb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-400">
              Room Code
            </p>
            <button
              type="button"
              onClick={() => copyText(room.roomCode, "code")}
              className="mt-1 inline-flex items-center gap-2.5 group"
              title="Tap to copy room code"
            >
              <span className="font-mono text-4xl font-bold tracking-[0.22em] text-amber-400">
                {room.roomCode}
              </span>
              <span className="rounded-lg bg-white/5 p-1.5 text-slate-400 group-hover:text-white">
                {copiedCode ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowQr((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-studio-elevated px-3 py-2 text-xs font-medium text-slate-300 hover:text-white"
          >
            <QrCode className="w-3.5 h-3.5 text-amber-400" />
            {showQr ? "Hide QR" : "Show QR"}
          </button>
        </div>

        {showQr && (
          <div className="mt-4 flex flex-col items-center">
            <div className="rounded-2xl bg-white p-3.5 shadow-lg">
              <QRCodeSVG
                value={shareUrl}
                size={168}
                level="M"
                bgColor="#ffffff"
                fgColor="#080a0f"
              />
            </div>
            <p className="mt-2.5 text-xs text-slate-400 text-center">
              Scan with any phone camera to join in one tap
            </p>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 px-3 text-xs font-semibold text-white hover:bg-white/15 active:scale-[0.98] transition"
          >
            <Share2 className="w-3.5 h-3.5 text-amber-400" />
            Share Invite
          </button>
          <button
            type="button"
            onClick={() => copyText(shareUrl, "link")}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-studio-elevated py-2.5 px-3 text-xs font-semibold text-slate-200 hover:border-white/20 active:scale-[0.98] transition"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Link Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" /> Copy Link
              </>
            )}
          </button>
        </div>

        {!room.tvHostUid && (
          <a
            href={tvUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2.5 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 py-2.5 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/15 transition"
          >
            <Monitor className="w-3.5 h-3.5 text-amber-400" />
            Open 16:9 TV Stage in New Window
          </a>
        )}
      </section>

      {/* Players List */}
      <section className="rounded-2xl border border-white/10 bg-studio-card p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-sm font-bold text-white">
              Players ({players.length}/8)
            </h2>
          </div>

          {isHost && mode === "demo" && onAddBot && players.length < 8 && (
            <button
              type="button"
              onClick={onAddBot}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 active:scale-[0.98] transition"
            >
              <Bot className="w-3.5 h-3.5" /> Add AI Bot
            </button>
          )}
        </div>

        <ul className="space-y-2">
          {players.map((p) => {
            const isMe = p.uid === uid;
            const isPlayerVip = p.uid === room.vipUid || p.uid === room.hostId;
            return (
              <li
                key={p.uid}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                  isMe
                    ? "border-amber-500/35 bg-amber-500/10"
                    : "border-white/5 bg-studio-elevated"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      p.isConnected ? "bg-emerald-400" : "bg-slate-600"
                    }`}
                  />
                  <span className="truncate font-medium text-sm text-white">
                    {p.name}
                    {isMe && (
                      <span className="ml-1.5 text-xs text-amber-400">(You)</span>
                    )}
                  </span>
                  {isPlayerVip && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-amber-300">
                      <Crown className="w-2.5 h-2.5" /> VIP
                    </span>
                  )}
                  {p.isBot && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-sky-300">
                      <Bot className="w-2.5 h-2.5" /> AI
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {p.score > 0 && (
                    <span className="font-mono text-[11px] text-amber-300">
                      {p.score}W
                    </span>
                  )}
                  {isHost && !isMe && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(p.uid)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-400 transition"
                      title={`Remove ${p.name}`}
                      aria-label={`Remove ${p.name}`}
                    >
                      <UserX className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* House Rules / Settings */}
      <section className="rounded-2xl border border-white/10 bg-studio-card p-4">
        <h2 className="font-display text-sm font-bold text-white mb-3">
          Table Rules {!isHost && <span className="text-xs font-normal text-slate-400">(Host controls)</span>}
        </h2>

        <div className="space-y-3">
          {/* Starting Dice */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-200">Starting Dice</p>
              <p className="text-[11px] text-slate-400">Dice under each player&apos;s cup</p>
            </div>
            <div className="inline-flex rounded-xl bg-studio-elevated p-1 border border-white/5">
              {([3, 5, 6] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    onUpdateSettings({ ...room.settings, startingDice: count })
                  }
                  className={`px-3 py-1 rounded-lg font-mono text-xs font-bold transition ${
                    room.settings.startingDice === count
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-400 hover:text-white disabled:opacity-60"
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          {/* Wild Ones */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <p className="text-sm font-medium text-slate-200">Wild Ones (1s)</p>
              <p className="text-[11px] text-slate-400">
                1s count as any face; halve qty to bid 1s
              </p>
            </div>
            <button
              type="button"
              disabled={!isHost}
              onClick={() =>
                onUpdateSettings({
                  ...room.settings,
                  wildOnes: !room.settings.wildOnes,
                })
              }
              className={`rounded-full px-3 py-1 font-mono text-xs font-bold transition ${
                room.settings.wildOnes
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "bg-white/5 text-slate-400 border border-white/10"
              }`}
            >
              {room.settings.wildOnes ? "ON" : "OFF"}
            </button>
          </div>

          {/* Spot On */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <p className="text-sm font-medium text-slate-200">Spot On Calls</p>
              <p className="text-[11px] text-slate-400">
                Exact count match wins +1 die back
              </p>
            </div>
            <button
              type="button"
              disabled={!isHost}
              onClick={() =>
                onUpdateSettings({
                  ...room.settings,
                  allowSpotOn: !room.settings.allowSpotOn,
                })
              }
              className={`rounded-full px-3 py-1 font-mono text-xs font-bold transition ${
                room.settings.allowSpotOn
                  ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                  : "bg-white/5 text-slate-400 border border-white/10"
              }`}
            >
              {room.settings.allowSpotOn ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </section>

      {/* Pinned Bottom Start Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-studio-bg/95 backdrop-blur-md px-4 pt-3 safe-bottom">
        <div className="max-w-md mx-auto">
          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartGame}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-500 py-4 font-display text-lg font-bold text-slate-950 shadow-glow hover:bg-amber-400 disabled:opacity-40 disabled:shadow-none active:scale-[0.99] transition"
            >
              <Play className="w-5 h-5 fill-current" />
              {players.length < 2
                ? mode === "demo"
                  ? "Add a Bot or 2nd Tab to Start"
                  : "Waiting for 2+ Players..."
                : `Start Game (${players.length} Players)`}
            </button>
          ) : (
            <div className="w-full rounded-2xl border border-white/10 bg-studio-card py-4 text-center text-sm font-medium text-slate-300">
              Waiting for{" "}
              <span className="text-amber-400 font-semibold">
                {room.vipUid ? room.players[room.vipUid]?.name ?? "VIP Host" : "TV Host"}
              </span>{" "}
              to start the game...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
