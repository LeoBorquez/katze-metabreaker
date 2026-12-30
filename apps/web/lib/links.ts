import type { CardLink, HowToWin } from './types';

export type Line = { from: string; to: string; kind: 'good' | 'bad' | 'idea' };

/** Sort one side by the average place of the cards it connects to, so that fewer lines cross. */
function untangle(names: string[], other: string[], lines: [string, string][]) {
  const place = (name: string) => {
    const ends = lines.filter(([a]) => a === name).map(([, b]) => other.indexOf(b));
    return ends.reduce((sum, i) => sum + i, 0) / ends.length;
  };
  return [...names].sort((a, b) => place(a) - place(b));
}

/**
 * The cards of two decks in two columns, with a line for everything one does to the other. Lines always
 * run from the deck on the left to the deck on the right; `kind` says who gains from it.
 */
export function network({ help, risk, ideas }: HowToWin) {
  const flat = (links: CardLink[]) => links.flatMap((l) => l.to.map((to) => [l.card, to] as const));
  const lines: Line[] = [
    ...flat(help).map(([from, to]) => ({ from, to, kind: 'good' as const })),
    ...flat(ideas).map(([from, to]) => ({ from, to, kind: 'idea' as const })),
    ...flat(risk).map(([from, to]) => ({ from: to, to: from, kind: 'bad' as const })),
  ];
  const right = [...new Set(lines.map((l) => l.to))];
  const left = untangle(
    [...new Set(lines.map((l) => l.from))],
    right,
    lines.map((l) => [l.from, l.to]),
  );
  return {
    left,
    right: untangle(
      right,
      left,
      lines.map((l) => [l.to, l.from]),
    ),
    lines,
  };
}
