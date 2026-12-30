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

export type ResultList = {
  wins: number;
  losses: number;
  ties: number;
  placing: number | null;
  event: string;
  eventId: string;
  date: string;
  players: number;
  cards: ListCard[];
};

export type Deck = DeckSummary & {
  advice: Advice[];
  tech: { staples: Tech[]; tryout: Tech[]; doubt: Tech[] };
  lists: ResultList[];
  weeks: { start: string; players: number; n: number; win: number; share: number }[];
  cards: { name: string; avg: number; share: number; kind: Kind; ref: string }[];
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
