import type { CSSProperties } from 'react';
import type { ListCard } from './types';

export const pct = (x: number, digits = 0) => `${(100 * x).toFixed(digits)}%`;

export const signed = (x: number, digits = 0) =>
  `${x >= 0 ? '+' : '−'}${Math.abs(100 * x).toFixed(digits)}`;

export const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** Half-width of the 95% interval around a win rate. Same formula as graph/meta.py. */
export const margin = (win: number, n: number) =>
  1.96 * Math.sqrt(Math.max(win * (1 - win), 0.01) / n);

export type Verdict = 'good' | 'bad' | 'even';

/** Which side of 50% the result is on, and whether there are enough matches to be sure of it. */
export function verdict(win: number, n: number): { side: Verdict; sure: boolean } {
  const side = win < 0.45 ? 'bad' : win > 0.55 ? 'good' : 'even';
  return { side, sure: side === 'even' || Math.abs(win - 0.5) > margin(win, n) };
}

export type Rating = 'Good' | 'Even' | 'Hard' | 'Very hard';

/** The rating of a matchup and the reason for it. guides/README.md has the same rules. */
export function rating(win: number, n: number): { name: Rating; why: string } {
  const half = margin(win, n);
  if (win - half > 0.5) return { name: 'Good', why: 'the whole range is above 50%.' };
  if (win + half < 0.5) return { name: 'Very hard', why: 'the whole range is below 50%.' };
  if (win <= 0.41)
    return { name: 'Hard', why: '50% is inside the range, but it wins 41% or less.' };
  return { name: 'Even', why: '50% is inside the range.' };
}

export const cardUrl = (ref: string) => `https://limitlesstcg.com/cards/${ref}`;

/** The card's picture, 274 pixels wide. `meta.py pictures` puts it there. */
export const cardImage = (ref: string) =>
  `${process.env.BASE_PATH ?? ''}/pictures/${ref.replace('/', '-')}.png`;

/** A deck's part of the playbook. It opens with its best lists. */
export const bookUrl = (id: string) => `/playbook/${id}/`;
export const playUrl = (id: string) => `/playbook/${id}/how-to-play/`;
export const allMatchupsUrl = (id: string) => `/playbook/${id}/matchups/`;

/** The page on how one deck beats another. */
export const vsUrl = (id: string, opp: string) => `/decks/${id}/vs/${opp}/`;

const KINDS = [
  ['pokemon', 'Pokémon'],
  ['trainer', 'Trainer'],
  ['energy', 'Energy'],
] as const;

export const byKind = <T extends { kind: string }>(cards: T[]) =>
  KINDS.map(([kind, label]) => ({ label, cards: cards.filter((c) => c.kind === kind) }));

/** Plain text list in the format deck builders import. */
export const listText = (cards: ListCard[]) =>
  byKind(cards)
    .map(
      (g) =>
        `${g.label}: ${g.cards.reduce((n, c) => n + c.count, 0)}\n` +
        g.cards.map((c) => `${c.count} ${c.name} ${c.ref.replace('/', ' ')}`).join('\n'),
    )
    .join('\n\n');

export const joinNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Numbers for the stylesheet to calculate with: `{ w: 2 }` becomes `--w: 2`. */
export const vars = (values: Record<string, string | number>) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [`--${k}`, v])) as CSSProperties;

export const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** 1 is '1st', 2 is '2nd', 12 is '12th'. */
export const ordinal = (n: number) => {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${(!teen && ['', 'st', 'nd', 'rd'][n % 10]) || 'th'}`;
};
