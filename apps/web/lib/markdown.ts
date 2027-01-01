/** The part of Markdown that the files in guides/ use. */
export type Block =
  | { kind: 'heading'; level: number; text: string; id: string }
  | { kind: 'text'; text: string }
  | { kind: 'list'; ordered: boolean; start: number; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'cards'; list: string };

/** The same ids as GitHub, so a link to a heading works in both places. */
export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replace(/ /g, '-');

const ITEM = /^(?:([-*])|(\d+)\.) +(.*)$/;
/** `<!-- cards: n-zoroark -->` shows content/lists/n-zoroark.json as pictures in place of the next table. */
const CARDS = /^<!-- cards: (\S+) -->$/;
const PLAIN = /^(#|\||<!--|[-*] |\d+\. |$)/;

const cells = (row: string) =>
  row
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

export function parse(source: string): Block[] {
  const lines = source.split('\n').map((l) => l.trimEnd());
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const heading = /^(#+) (.*)$/.exec(line);
    const item = ITEM.exec(line);
    const cards = CARDS.exec(line);
    if (heading) {
      const text = heading[2]!;
      blocks.push({ kind: 'heading', level: heading[1]!.length, text, id: slug(text) });
      i++;
    } else if (cards) {
      blocks.push({ kind: 'cards', list: cards[1]! });
      i++;
      while (i < lines.length && (!lines[i] || lines[i]!.startsWith('|'))) i++;
    } else if (line.startsWith('|')) {
      const rows: string[][] = [];
      for (; lines[i]?.startsWith('|'); i++) rows.push(cells(lines[i]!));
      // The second row only draws the line under the head.
      blocks.push({ kind: 'table', head: rows[0]!, rows: rows.slice(2) });
    } else if (item) {
      const ordered = !item[1];
      const items: string[] = [];
      for (; i < lines.length; i++) {
        const next = ITEM.exec(lines[i]!);
        if (next && !next[1] === ordered) items.push(next[3]!);
        else if (/^ +\S/.test(lines[i]!) && items.length) {
          items.push(`${items.pop()} ${lines[i]!.trim()}`);
        } else break;
      }
      blocks.push({ kind: 'list', ordered, start: Number(item[2] ?? 1), items });
    } else if (!line || line.startsWith('<!--')) {
      i++;
    } else {
      const text = [line];
      for (i++; i < lines.length && !PLAIN.test(lines[i]!); i++) text.push(lines[i]!);
      blocks.push({ kind: 'text', text: text.join(' ') });
    }
  }
  return blocks;
}

export type Inline =
  | { kind: 'text' | 'strong' | 'mark'; text: string }
  | { kind: 'link'; text: string; to: string };

/** How sure a statement is. guides/README.md explains them. */
export const MARKS: Record<string, string> = {
  Card: 'Follows from the printed card text and simple arithmetic.',
  Tournament:
    'Results of online tournaments. They show what goes together with winning, not the reason for it.',
  Simulator: 'Games between two bots. Only Dragapult is tested so far.',
  Idea: 'A suggestion that nobody has tested yet.',
};

const names = Object.keys(MARKS).join('|');
const INLINE = new RegExp(
  `\\(\\*\\*(${names})\\*\\*\\)|\\*\\*(${names})\\*\\*:?|\\*\\*(.+?)\\*\\*|\\[(.+?)\\]\\((.+?)\\)`,
  'g',
);

export function inline(text: string): Inline[] {
  const parts: Inline[] = [];
  let from = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > from) parts.push({ kind: 'text', text: text.slice(from, m.index) });
    from = m.index + m[0].length;
    const mark = m[1] ?? m[2];
    if (mark) parts.push({ kind: 'mark', text: mark });
    else if (m[3]) parts.push({ kind: 'strong', text: m[3] });
    else parts.push({ kind: 'link', text: m[4]!, to: m[5]! });
  }
  if (from < text.length) parts.push({ kind: 'text', text: text.slice(from) });
  return parts;
}
