import fs from 'node:fs';
import path from 'node:path';
import type { CardInfo, Deck, HowToWin, Japan, SavedList, Site } from './types';

// Read at build time only. `make data` creates these files.
const DATA = path.join(process.cwd(), 'data');
const LISTS = path.join(process.cwd(), '..', '..', 'content', 'lists');

function read<T>(file: string): T {
  if (!fs.existsSync(file)) throw new Error(`${file} is missing. Run "make data" first.`);
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}

export const getSite = () => read<Site>(path.join(DATA, 'site.json'));
export const getJapan = () => read<Japan>(path.join(DATA, 'japan.json'));
export const getCards = () => read<CardInfo[]>(path.join(DATA, 'cards.json'));

let pictures: Map<string, string> | undefined;

/** The cards that have a picture, by name. */
export function getPictures(): Map<string, string> {
  const has = (ref: string) =>
    fs.existsSync(path.join(process.cwd(), 'public', 'pictures', `${ref.replace('/', '-')}.png`));
  pictures ??= new Map(
    getCards()
      .filter((c) => has(c.ref))
      .map((c) => [c.name, c.ref]),
  );
  return pictures;
}
export const getDeck = (id: string) => read<Deck>(path.join(DATA, 'decks', `${id}.json`));

export const getHowToWin = (id: string, opp: string) =>
  read<Record<string, HowToWin>>(path.join(DATA, 'matchups', `${id}.json`))[opp]!;

export function getSavedList(id: string): SavedList | null {
  const file = path.join(LISTS, `${id}.json`);
  return fs.existsSync(file) ? read<SavedList>(file) : null;
}

// A deck with too few recent matches loses its page, so its list is skipped until it returns.
export const savedListIds = () =>
  fs
    .readdirSync(LISTS)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace('.json', ''))
    .filter((id) => fs.existsSync(path.join(DATA, 'decks', `${id}.json`)));
