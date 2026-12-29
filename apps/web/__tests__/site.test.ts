import { describe, expect, it } from 'vitest';
import { getDeck, getSavedList, getSite, savedListIds } from '@/lib/data';
import { listText, verdict } from '@/lib/format';
import { layout, WIDTH } from '@/lib/layout';

const site = getSite();

describe('data', () => {
  it('has a page for every deck and only links to decks that have one', () => {
    const ids = new Set(site.decks.map((d) => d.id));
    for (const { id } of site.decks) {
      const deck = getDeck(id);
      for (const m of deck.vs) expect(ids.has(m.id)).toBe(true);
      for (const l of deck.lists) expect(l.cards.reduce((n, c) => n + c.count, 0)).toBe(60);
    }
  });
});

describe('saved lists', () => {
  it.each(savedListIds())('%s has 60 cards and balanced changes', (id) => {
    const list = getSavedList(id)!;
    const sum = (x: [number, string][]) => x.reduce((n, [c]) => n + c, 0);
    expect(list.deck).toBe(id);
    expect(list.cards.reduce((n, c) => n + c.count, 0)).toBe(60);
    expect(sum(list.in)).toBe(sum(list.out));
    expect(listText(list.cards)).toContain('Pokémon: 17');
  });
});

describe('verdict', () => {
  it('needs enough matches before it is sure', () => {
    expect(verdict(0.3, 100)).toEqual({ side: 'bad', sure: true });
    expect(verdict(0.4, 20)).toEqual({ side: 'bad', sure: false });
    expect(verdict(0.5, 10)).toEqual({ side: 'even', sure: true });
  });
});

describe('matchup map', () => {
  it('never overlaps two decks or leaves the drawing', () => {
    for (const d of site.decks) {
      const { nodes, top, bottom } = layout(d.vs);
      nodes.forEach((a, i) => {
        expect(a.x - a.w / 2).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w / 2).toBeLessThanOrEqual(WIDTH);
        expect(a.y - a.r).toBeGreaterThan(top);
        expect(a.y + a.r).toBeLessThan(bottom);
        for (const b of nodes.slice(i + 1)) {
          const apart =
            Math.abs(a.x - b.x) > (a.w + b.w) / 2 || Math.abs(a.y - b.y) > a.r + b.r + 30;
          expect(apart, `${d.name}: ${a.name} and ${b.name}`).toBe(true);
        }
      });
    }
  });
});
