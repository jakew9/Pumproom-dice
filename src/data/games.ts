export interface GameCatalogEntry {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  players: string;
  status: "live" | "coming-soon";
  tags: string[];
}

export const GAME_CATALOG: GameCatalogEntry[] = [
  {
    id: "liars-dice",
    slug: "/liars-dice",
    title: "Liar's Dice",
    tagline:
      "Hidden dice cups, escalating bluffs, wild 1s, and instant QR-code lobbies built for phones around the table.",
    players: "2–8 Players",
    status: "live",
    tags: ["Bluffing", "Phone Lobbies", "Wild 1s", "AI Bots"],
  },
];
