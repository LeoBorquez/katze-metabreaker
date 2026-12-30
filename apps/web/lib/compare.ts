import { byKind } from './format';
import type { ListCard } from './types';

/** Every card that the lists don't all play the same number of, by kind, with the copies in each list. */
export function differences(lists: ListCard[][]) {
  const counts = new Map<string, { card: ListCard; copies: number[] }>();
  lists.forEach((cards, i) => {
    for (const card of cards) {
      const row = counts.get(card.name) ?? { card, copies: lists.map(() => 0) };
      row.copies[i] = card.count;
      counts.set(card.name, row);
    }
  });
  const rows = [...counts.values()];
  const differ = rows
    .filter((r) => r.copies.some((n) => n !== r.copies[0]))
    .map((r) => ({ name: r.card.name, ref: r.card.ref, kind: r.card.kind, copies: r.copies }))
    .sort((a, b) => b.copies[0]! - a.copies[0]! || a.name.localeCompare(b.name));
  const same = rows.reduce((n, r) => n + Math.min(...r.copies), 0);
  return { groups: byKind(differ).filter((g) => g.cards.length), same };
}
