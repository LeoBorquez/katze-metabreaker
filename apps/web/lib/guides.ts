import fs from 'node:fs';
import path from 'node:path';
import { getSite } from './data';
import { playUrl, vsUrl } from './format';
import { parse, type Block } from './markdown';

// Written by hand in guides/<deck id>/. README.md is the deck guide, every other file is one matchup.
export const GUIDES = path.join(process.cwd(), '..', '..', 'guides');

export type Guide = {
  /** The line that starts with "Goal:". Only matchups have one. */
  goal: string | null;
  /** The first paragraph under the title. */
  intro: string;
  /** The days that its numbers about cards are from. Only deck guides have this line. */
  dated: string | null;
  /** No player has checked it yet. */
  draft: boolean;
  blocks: Block[];
};

/** Parts of the files that the site shows in another way, or that are notes for the writer. */
const LEFT_OUT = ['Matchups', 'Review'];
const GOAL = /^\*\*Goal:\*\* /;

function read(file: string): Guide | null {
  if (!fs.existsSync(file)) return null;
  const source = fs.readFileSync(file, 'utf8');
  const all = parse(source);
  const isSection = (b: Block) => b.kind === 'heading' && b.level === 2;
  const first = all.findIndex(isSection);
  const opening = all.slice(0, first).flatMap((b) => (b.kind === 'text' ? [b.text] : []));
  const goal = opening.find((t) => GOAL.test(t))?.replace(GOAL, '');
  let keep = true;
  const blocks = all.slice(first).filter((b) => {
    if (b.kind === 'heading' && b.level === 2) keep = !LEFT_OUT.includes(b.text);
    return keep;
  });
  // The last line only points to the other files. The site has links to them on every page.
  const last = blocks.at(-1);
  if (last?.kind === 'text' && last.text.startsWith('The list and the helpers')) blocks.pop();
  return {
    goal: goal ?? null,
    intro: opening[0] ?? '',
    dated: opening.find((t) => t.startsWith('Numbers about cards')) ?? null,
    draft: /^Status: first draft$/m.test(source),
    blocks,
  };
}

export const deckGuide = (id: string) => read(path.join(GUIDES, id, 'README.md'));
export const matchupGuide = (id: string, opp: string) => read(path.join(GUIDES, id, `${opp}.md`));

/** The opponents that have a written guide. */
export function writtenFor(id: string): Set<string> {
  const folder = path.join(GUIDES, id);
  if (!fs.existsSync(folder)) return new Set();
  const files = fs.readdirSync(folder).filter((f) => f.endsWith('.md') && f !== 'README.md');
  return new Set(files.map((f) => f.replace('.md', '')));
}

export const guideDecks = () =>
  fs.readdirSync(GUIDES).filter((f) => fs.existsSync(path.join(GUIDES, f, 'README.md')));

/** Turns a link between two files in guides/ into one between pages. Null when there is no page. */
export function guideLink(id: string, to: string): string | null {
  if (/^(https?:|#)/.test(to)) return to;
  const [file, hash] = to.split('#');
  if (file === '../README.md') return '#marks';
  if (file === 'README.md') return `${playUrl(id)}${hash ? `#${hash}` : ''}`;
  const opp = file!.replace('.md', '');
  const met = getSite()
    .decks.find((d) => d.id === id)
    ?.vs.some((m) => m.id === opp);
  return met ? vsUrl(id, opp) : null;
}

export type Heading = { id: string; text: string };

export const headings = (guide: Guide | null): Heading[] =>
  (guide?.blocks ?? []).flatMap((b) =>
    b.kind === 'heading' && b.level === 2 ? [{ id: b.id, text: b.text }] : [],
  );
