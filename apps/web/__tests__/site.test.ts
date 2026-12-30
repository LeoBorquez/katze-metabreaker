import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compare } from '@/lib/compare';
import { getDeck, getHowToWin, getJapan, getSavedList, getSite, savedListIds } from '@/lib/data';
import { listText, verdict } from '@/lib/format';
import { LABEL, layout, WIDE, WIDTH } from '@/lib/layout';
import { network } from '@/lib/links';
import { spritesOf } from '@/lib/sprites';

const site = getSite();

describe('data', () => {
  it('has a page for every deck and only links to decks that have one', () => {
    const ids = new Set(site.decks.map((d) => d.id));
    for (const { id } of site.decks) {
      const deck = getDeck(id);
      for (const m of deck.vs) expect(ids.has(m.id)).toBe(true);
      for (const l of deck.lists) {
        expect(l.cards.reduce((n, c) => n + c.count, 0)).toBe(60);
        expect(l.win).toBeGreaterThan(deck.win);
      }
    }
  });
});

describe('how to win', () => {
  it('covers every matchup, and every card has a line and a page', () => {
    for (const d of site.decks) {
      for (const m of d.vs) {
        const data = getHowToWin(d.id, m.id);
        const { left, right, lines } = network(data);
        for (const name of [...left, ...right]) expect(data.refs[name], name).toBeTruthy();
        for (const l of lines) {
          expect(left).toContain(l.from);
          expect(right).toContain(l.to);
        }
        for (const l of [...data.help, ...data.risk, ...data.ideas]) {
          expect(l.to.length, `${d.name}, ${m.name}: ${l.card}`).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('routes', () => {
  it('take at least 6 Prize cards and only name cards with a page', () => {
    for (const d of site.decks) {
      for (const m of d.vs) {
        const { route, refs } = getHowToWin(d.id, m.id);
        if (!route) continue;
        const prizes = route.steps.reduce((n, s) => n + s.prizes, 0);
        expect(prizes, `${d.name}, ${m.name}`).toBeGreaterThanOrEqual(6);
        expect(route.attacks).toBe(route.steps.reduce((n, s) => n + s.count * s.hits, 0));
        for (const s of route.steps) expect(refs[s.target], s.target).toBeTruthy();
      }
    }
  });
});

describe('list comparison', () => {
  it('shares only cards every list plays, and adds up to 60 for each', () => {
    const size = (cards: { count: number }[]) => cards.reduce((n, c) => n + c.count, 0);
    for (const { id, name } of site.decks) {
      const lists = getDeck(id).lists.map((l) => l.cards);
      if (lists.length < 2) continue;
      const { base, extras } = compare(lists);
      for (const e of extras) expect(size(base) + size(e), name).toBe(60);
      // A card added by every list would belong to the shared ones.
      for (const c of extras[0]!) {
        expect(
          extras.every((e) => e.some((x) => x.name === c.name)),
          c.name,
        ).toBe(false);
      }
    }
  });
});

describe('Japan', () => {
  it('counts every spot once and shows full lists', () => {
    const { decks, spots, events } = getJapan();
    expect(decks.reduce((n, d) => n + d.spots, 0)).toBeLessThanOrEqual(spots);
    expect(decks.reduce((n, d) => n + d.wins, 0)).toBeLessThanOrEqual(events);
    for (const { id, name } of site.decks) {
      const { japan } = getDeck(id);
      if (!japan) continue;
      expect(japan.lists.length, name).toBeLessThanOrEqual(3);
      for (const l of japan.lists) expect(l.cards.reduce((n, c) => n + c.count, 0)).toBe(60);
    }
  });
});

describe('saved lists', () => {
  it.each(savedListIds())('%s has 60 cards and balanced changes', (id) => {
    const list = getSavedList(id)!;
    const sum = (x: [number, string][]) => x.reduce((n, [c]) => n + c, 0);
    expect(list.deck).toBe(id);
    expect(list.cards.reduce((n, c) => n + c.count, 0)).toBe(60);
    if (list.changes) expect(sum(list.changes.in)).toBe(sum(list.changes.out));
    const pokemon = list.cards.filter((c) => c.kind === 'pokemon');
    expect(listText(list.cards)).toContain(`Pokémon: ${pokemon.reduce((n, c) => n + c.count, 0)}`);
  });
});

describe('verdict', () => {
  it('needs enough matches before it is sure', () => {
    expect(verdict(0.3, 100)).toEqual({ side: 'bad', sure: true });
    expect(verdict(0.4, 20)).toEqual({ side: 'bad', sure: false });
    expect(verdict(0.5, 10)).toEqual({ side: 'even', sure: true });
  });
});

describe('sprites', () => {
  it('has a file for every sprite it names', () => {
    for (const d of site.decks) {
      for (const s of spritesOf(d.id)) {
        expect(fs.existsSync(path.join('public', 'sprites', `${s.name}.png`)), s.name).toBe(true);
      }
    }
  });
});

describe('matchup map', () => {
  it.each([WIDTH, WIDE])('never overlaps two decks or leaves a court of %i', (width) => {
    for (const d of site.decks) {
      const { nodes, top, bottom } = layout(d.id, d.name, d.vs, width);
      nodes.forEach((a, i) => {
        expect(a.x - a.w / 2).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w / 2).toBeLessThanOrEqual(width);
        expect(a.y - a.up).toBeGreaterThanOrEqual(top);
        expect(a.y + LABEL).toBeLessThanOrEqual(bottom);
        for (const b of nodes.slice(i + 1)) {
          const [high, low] = a.y < b.y ? [a, b] : [b, a];
          const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || high.y + LABEL < low.y - low.up;
          expect(apart, `${d.name}: ${a.name} and ${b.name}`).toBe(true);
        }
      });
    }
  });
});
