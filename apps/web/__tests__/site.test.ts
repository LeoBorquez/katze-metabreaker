import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compare } from '@/lib/compare';
import { getDeck, getHowToWin, getJapan, getSavedList, getSite, savedListIds } from '@/lib/data';
import { listText, verdict } from '@/lib/format';
import { deckGuide, guideDecks, GUIDES, guideLink, matchupGuide, writtenFor } from '@/lib/guides';
import { LABEL, layout, WIDE, WIDTH } from '@/lib/layout';
import { network } from '@/lib/links';
import { inline, parse, type Block } from '@/lib/markdown';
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

describe('guides', () => {
  const parts = (text: string) =>
    inline(text).flatMap((p) => (p.kind === 'strong' ? inline(p.text) : [p]));
  const texts = (blocks: Block[]) =>
    blocks.flatMap((b) => {
      if (b.kind === 'table') return [b.head, ...b.rows].flat();
      if (b.kind === 'list') return b.items;
      return b.kind === 'cards' ? [] : [b.text];
    });

  it.each(guideDecks())('%s only uses Markdown that the site can show', (id) => {
    const guides = [deckGuide(id)!, ...[...writtenFor(id)].map((opp) => matchupGuide(id, opp)!)];
    for (const guide of guides) {
      expect(guide.blocks.length).toBeGreaterThan(0);
      for (const text of texts(guide.blocks)) {
        for (const part of parts(text)) {
          expect(part.text, text).not.toMatch(/\*\*|^>|```|!\[|\]\(/);
        }
      }
      for (const b of guide.blocks) {
        if (b.kind === 'table') for (const r of b.rows) expect(r.length).toBe(b.head.length);
      }
    }
    for (const opp of writtenFor(id)) expect(matchupGuide(id, opp)!.goal, opp).toBeTruthy();
  });

  it.each(guideDecks())('%s links to files and headings that exist', (id) => {
    for (const file of fs.readdirSync(path.join(GUIDES, id))) {
      const source = fs.readFileSync(path.join(GUIDES, id, file), 'utf8');
      for (const part of texts(parse(source)).flatMap(parts)) {
        if (part.kind !== 'link' || part.to.startsWith('http')) continue;
        const [to, hash] = part.to.split('#');
        const target = path.join(GUIDES, id, to || file);
        expect(fs.existsSync(target), `${file}: ${part.to}`).toBe(true);
        if (!hash) continue;
        const ids = parse(fs.readFileSync(target, 'utf8')).map((b) => b.kind === 'heading' && b.id);
        expect(ids, `${file}: ${part.to}`).toContain(hash);
      }
    }
  });

  it.each(guideDecks())('%s shows the same 60 cards as pictures and as text', (id) => {
    const source = fs.readFileSync(path.join(GUIDES, id, 'README.md'), 'utf8');
    const marker = /^<!-- cards: (\S+) -->$/m.exec(source);
    if (!marker) return;
    const table = parse(source.replace(marker[0], '')).find((b) => b.kind === 'table');
    const written = (table as Extract<Block, { kind: 'table' }>).rows
      .flat()
      .flatMap((cell) => /^(\d+) (.+?)(?: \(ACE SPEC\))?$/.exec(cell)?.slice(1).join(' ') ?? []);
    const saved = getSavedList(marker[1]!)!.cards.map((c) => `${c.count} ${c.name}`);
    expect(written.sort()).toEqual(saved.sort());
  });

  it('turns links between files into links between pages', () => {
    expect(guideLink('n-zoroark', 'README.md#a')).toBe('/playbook/n-zoroark/how-to-play/#a');
    expect(guideLink('n-zoroark', '../README.md')).toBe('#marks');
    expect(guideLink('n-zoroark', 'no-such-deck.md')).toBeNull();
  });
});

describe('markdown', () => {
  it('keeps the numbers of a list that a table interrupts', () => {
    const blocks = parse('1. One\n   more\n2. Two\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n3. Three');
    expect(blocks).toEqual([
      { kind: 'list', ordered: true, start: 1, items: ['One more', 'Two'] },
      { kind: 'table', head: ['A', 'B'], rows: [['1', '2']] },
      { kind: 'list', ordered: true, start: 3, items: ['Three'] },
    ]);
  });

  it('finds marks, bold text and links', () => {
    expect(inline('**Go** [there](a.md) now. (**Card**)')).toEqual([
      { kind: 'strong', text: 'Go' },
      { kind: 'text', text: ' ' },
      { kind: 'link', text: 'there', to: 'a.md' },
      { kind: 'text', text: ' now. ' },
      { kind: 'mark', text: 'Card' },
    ]);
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
