import type { ListCard } from './types';

/** A card with its copies on top of the shared ones, and how many the list plays in all. */
export type ExtraCard = ListCard & { total: number };

const KIND = { pokemon: 0, trainer: 1, energy: 2 };
const inOrder = (a: ListCard, b: ListCard) =>
  KIND[a.kind] - KIND[b.kind] || b.count - a.count || a.name.localeCompare(b.name);

/** Split lists into the cards all of them play and what each one adds to that. */
export function compare(lists: ListCard[][]) {
  const copies = (list: ListCard[], name: string) => list.find((c) => c.name === name)?.count ?? 0;
  const shared = (name: string) => Math.min(...lists.map((l) => copies(l, name)));
  const only = (list: ListCard[], count: (c: ListCard) => number): ExtraCard[] =>
    list
      .map((c) => ({ ...c, total: c.count, count: count(c) }))
      .filter((c) => c.count > 0)
      .sort(inOrder);
  return {
    base: only(lists[0]!, (c) => shared(c.name)),
    extras: lists.map((list) => only(list, (c) => c.count - shared(c.name))),
  };
}
