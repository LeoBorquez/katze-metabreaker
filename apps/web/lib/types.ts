export type Matchup = { id: string; name: string; n: number; win: number; share: number };

export type DeckSummary = {
  id: string;
  name: string;
  n: number;
  players: number;
  share: number;
  win: number;
  weak: string | null;
  trend: number | null;
  vs: Matchup[];
};

export type Site = {
  first: string;
  last: string;
  events: number;
  matches: number;
  players: number;
  minPlayers: number;
  decks: DeckSummary[];
};

export type Kind = 'pokemon' | 'trainer' | 'energy';
export type ListCard = { count: number; name: string; ref: string; kind: Kind };
export type Tech = {
  card: string;
  n: number;
  players: number;
  lift: number;
  se: number;
  share: number;
  avg: number;
};

export type Advice = {
  id: string;
  name: string;
  n: number;
  win: number;
  weak: string | null;
  attackers: { name: string; decks: number }[];
  helped: { card: string; n: number; players: number; lift: number; se: number }[];
};

/** One exact list, with its results from every tournament it was played in. */
export type BestList = {
  wins: number;
  losses: number;
  ties: number;
  win: number;
  players: number;
  runs: number;
  first: string;
  last: string;
  best: { placing: number | null; players: number; event: string; eventId: string; date: string };
  cards: ListCard[];
};

/** A top 16 list from a Japanese City League. There are no match results. */
export type JapanList = {
  placing: number;
  city: string;
  date: string;
  eventId: string;
  listId: string;
  cards: ListCard[];
};

/** How a deck did in the saved City Leagues. `share` is of all top 16 spots. */
export type JapanResult = { spots: number; share: number; wins: number };

export type Japan = {
  first: string | null;
  last: string | null;
  events: number;
  spots: number;
  decks: (JapanResult & { id: string; name: string })[];
};

export type Deck = DeckSummary & {
  /** Null when the deck took no top 16 spot. */
  japan: (JapanResult & { lists: JapanList[] }) | null;
  advice: Advice[];
  tech: { staples: Tech[]; tryout: Tech[]; doubt: Tech[] };
  lists: BestList[];
  weeks: { start: string; players: number; n: number; win: number; share: number }[];
  cards: { name: string; avg: number; share: number; kind: Kind; ref: string }[];
};

/** A card, the opposing cards it matters against, and why. */
export type CardLink = { card: string; to: string[]; text: string };
export type Idea = CardLink & { share: number };

/** The fewest attacks that take 6 Prize cards. */
export type Route = {
  attacks: number;
  setup: string[];
  steps: {
    target: string;
    count: number;
    prizes: number;
    card: string;
    hits: number;
    text: string;
  }[];
  /** A card of the opponent that makes a knockout worth 1 Prize card less. */
  fewer: string[];
  /** The fighter to knock out instead when a target isn't in play. */
  extra: string | null;
};

/** Worked out by graph/meta.py from what the cards say. */
export type HowToWin = {
  help: CardLink[];
  risk: CardLink[];
  ideas: Idea[];
  route: Route | null;
  refs: Record<string, string>;
};

export type CardInfo = {
  name: string;
  kind: Kind;
  ref: string;
  type: string | null;
  hp: number | null;
  weak: string | null;
  share: number;
  decks: { id: string; name: string; share: number; avg: number }[];
};

/** A list kept by hand in content/lists/<deck id>.json */
export type SavedList = {
  deck: string;
  updated: string;
  summary: string;
  why: string[];
  /** Left out when the list is shown as it was played. */
  changes?: { from: string; out: [number, string][]; in: [number, string][] };
  cards: ListCard[];
};
