import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Bot,
  Cast,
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
import type { CastSenderSnapshot } from "../services/cast";
import type { GameSettings, Room } from "../types/game";
import { RoomMedallion } from "./PirateUi";

interface LobbyScreenProps {
  room: Room;
  uid: string;
  mode: "firebase" | "demo";
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onKickPlayer: (targetUid: string) => Promise<void>;
  onUpdateSettings: (settings: GameSettings) => Promise<void>;
  onAddBot?: () => Promise<void>;
  onCastToTv?: () => Promise<void>;
  onStopCast?: () => void;
  castState?: CastSenderSnapshot;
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
  onCastToTv,
  onStopCast,
  castState,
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
      ? `${window.location.origin}/tv/${room.roomCode}`
      : `/tv/${room.roomCode}`;

  const shortTvHost =
    typeof window !== "undefined"
      ? `${window.location.host}/tv/${room.roomCode}`
      : `play.pumproom.democrat/tv/${room.roomCode}`;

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
          title: `Join Liar's Dice · Ship ${room.roomCode}`,
          text: `Board my Liar's Dice table (Seal: ${room.roomCode})`,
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
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#2a3833] bg-studio-card/90 px-3 py-2 text-xs font-medium text-parchment hover:border-amber-400/40"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-400" /> Abandon
        </button>

        <span className="font-mono text-[11px] uppercase tracking-widest text-sky-300/80">
          {mode === "demo" ? "Ghost Deck" : "Harbor Lobby"}
        </span>

        <button
          type="button"
          onClick={onOpenRules}
          className="inline-flex items-center gap-1 rounded-xl border border-[#2a3833] bg-studio-card/90 px-3 py-2 text-xs font-medium text-parchment hover:border-amber-400/40"
        >
          <HelpCircle className="w-3.5 h-3.5 text-amber-400" /> Code
        </button>
      </header>

      {/* Aztec Seal Room Code + Parchment Treasure Chart QR */}
      <section className="driftwood-card rounded-2xl p-5 mb-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => copyText(room.roomCode, "code")}
            className="inline-flex items-center gap-3.5 text-left group"
            title="Tap to copy ship code"
          >
            <RoomMedallion code={room.roomCode} size="md" label={`Room code ${room.roomCode}`} />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-slate-400">
                Aztec Ship Seal
              </p>
              <span className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-amber-300 group-hover:text-amber-200">
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Seal Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Tap seal to copy
                  </>
                )}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowQr((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2a3833] bg-studio-elevated px-3 py-2 text-xs font-medium text-parchment hover:border-amber-400/40"
          >
            <QrCode className="w-3.5 h-3.5 text-amber-400" />
            {showQr ? "Hide Chart" : "Show Chart"}
          </button>
        </div>

        {showQr && (
          <div className="mt-4 flex flex-col items-center">
            <div className="parchment rounded-2xl p-3.5">
              <div className="rounded-xl bg-white p-2 shadow-inner">
                <QRCodeSVG
                  value={shareUrl}
                  size={160}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#1f1408"
                />
              </div>
              <p className="mt-2 font-display text-[10px] font-bold uppercase tracking-[0.18em] ink-soft text-center">
                Scan chart to board ship
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/15 py-2.5 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 active:scale-[0.98] transition"
          >
            <Share2 className="w-3.5 h-3.5 text-amber-400" />
            Send Parley
          </button>
          <button
            type="button"
            onClick={() => copyText(shareUrl, "link")}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#2b3a35] bg-studio-elevated py-2.5 px-3 text-xs font-semibold text-parchment hover:border-amber-400/35 active:scale-[0.98] transition"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Chart Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" /> Copy Link
              </>
            )}
          </button>
        </div>

        {onCastToTv && (
          castState?.isConnected && castState.castRoomCode === room.roomCode ? (
            <div className="mt-2.5 w-full flex items-center justify-between gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 py-2.5 px-3 text-xs text-sky-100">
              <span className="inline-flex items-center gap-2 truncate">
                <Cast className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span className="truncate">
                  Castin&apos; to {castState.deviceName ?? "Chromecast"}
                </span>
              </span>
              {onStopCast && (
                <button
                  type="button"
                  onClick={onStopCast}
                  className="shrink-0 font-mono text-[10px] uppercase text-sky-200 hover:text-white underline"
                >
                  Stop
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              disabled={busy || castState?.isConnecting}
              onClick={() => void onCastToTv()}
              className="mt-2.5 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 py-2.5 px-3 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50 transition"
            >
              <Cast className="w-3.5 h-3.5 text-sky-300" />
              {castState?.isConnecting
                ? "Connectin' to Chromecast..."
                : "Cast Captain's Cabin to Chromecast"}
            </button>
          )
        )}

        {mode === "firebase" && castState?.sdkChecked && !castState.sdkAvailable && !room.tvHostUid && (
          <p className="mt-2.5 rounded-xl border border-[#25332e] bg-black/25 px-3 py-2 text-[11px] text-slate-400 text-center">
            Chromecast button needs <span className="text-parchment">Android Chrome</span> or{" "}
            <span className="text-parchment">Desktop Chrome</span> (not supported by iPhone browsers).
          </p>
        )}

        {!room.tvHostUid && (
          <div className="mt-2.5 space-y-1.5">
            <a
              href={tvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 py-2.5 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/15 transition"
            >
              <Monitor className="w-3.5 h-3.5 text-amber-400" />
              Open 16:9 Captain&apos;s Cabin TV in New Window
            </a>
            <p className="text-center font-mono text-[11px] text-slate-400">
              TV browser URL:{" "}
              <span className="text-amber-300 select-all">{shortTvHost}</span>
            </p>
          </div>
        )}
      </section>

      {/* Crew List */}
      <section className="driftwood-card rounded-2xl p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-sm font-bold text-parchment">
              Crew Aboard ({players.length}/8)
            </h2>
          </div>

          {isHost && onAddBot && players.length < 8 && (
            <button
              type="button"
              disabled={busy}
              onClick={onAddBot}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 active:scale-[0.98] transition"
            >
              <Bot className="w-3.5 h-3.5" /> + Add Computer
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
                className={`nameplate flex items-center justify-between rounded-xl px-3.5 py-2.5 ${
                  isMe ? "nameplate-active" : ""
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      p.isConnected
                        ? "bg-sky-400 shadow-[0_0_8px_rgba(45,212,191,0.75)]"
                        : "bg-slate-600"
                    }`}
                  />
                  <span className="truncate font-medium text-sm text-parchment">
                    {p.name}
                    {isMe && (
                      <span className="ml-1.5 text-xs text-amber-400">(Ye)</span>
                    )}
                  </span>
                  {isPlayerVip && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-amber-300">
                      <Crown className="w-2.5 h-2.5" /> CAPTAIN
                    </span>
                  )}
                  {p.isBot && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 border border-sky-400/30 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-sky-300">
                      <Bot className="w-2.5 h-2.5" /> CPU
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
                      title={`Walk the plank: ${p.name}`}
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

      {/* Ship's Articles / Settings */}
      <section className="driftwood-card rounded-2xl p-4">
        <h2 className="font-display text-sm font-bold text-parchment mb-3">
          Ship&apos;s Articles{" "}
          {!isHost && (
            <span className="text-xs font-normal text-slate-400">(Captain&apos;s command)</span>
          )}
        </h2>

        <div className="space-y-3">
          {/* Starting Dice */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-parchment">Starting Bones</p>
              <p className="text-[11px] text-slate-400">Bones rattled beneath each cup</p>
            </div>
            <div className="inline-flex rounded-xl bg-studio-elevated p-1 border border-[#25332e]">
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
                      : "text-slate-400 hover:text-parchment disabled:opacity-60"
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
              <p className="text-sm font-medium text-parchment">Cursed Ones (1s Wild)</p>
              <p className="text-[11px] text-slate-400">
                1s count as any face; halve qty to wager 1s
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
                  ? "bg-sky-500/20 text-sky-300 border border-sky-400/50"
                  : "bg-white/5 text-slate-400 border border-white/10"
              }`}
            >
              {room.settings.wildOnes ? "ON" : "OFF"}
            </button>
          </div>

          {/* Spot On */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <p className="text-sm font-medium text-parchment">Spot On Calls</p>
              <p className="text-[11px] text-slate-400">
                Exact count wins +1 cursed bone back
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
                  ? "bg-sky-500/20 text-sky-300 border border-sky-400/50"
                  : "bg-white/5 text-slate-400 border border-white/10"
              }`}
            >
              {room.settings.allowSpotOn ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </section>

      {/* Pinned Bottom Start Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#25332e] bg-[#060b0a]/95 backdrop-blur-md px-4 pt-3 safe-bottom">
        <div className="max-w-md mx-auto">
          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartGame}
              className="gold-button w-full inline-flex items-center justify-center gap-2 rounded-2xl py-4 font-display text-lg font-bold disabled:opacity-40 disabled:shadow-none active:scale-[0.99] transition"
            >
              <Play className="w-5 h-5 fill-current" />
              {players.length < 2
                ? "Add a Computer or Wait for 2+ Players"
                : `Hoist Anchor (${players.length} Players)`}
            </button>
          ) : (
            <div className="driftwood-card w-full rounded-2xl py-4 text-center text-sm font-medium text-slate-300">
              Awaitin&apos;{" "}
              <span className="text-amber-400 font-semibold">
                {room.vipUid ? room.players[room.vipUid]?.name ?? "Captain" : "TV Host"}
              </span>{" "}
              to weigh anchor...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
