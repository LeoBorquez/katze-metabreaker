import type { ReactNode } from 'react';
import { getDeck } from '@/lib/data';
import { deckGuide, writtenFor, type Heading } from '@/lib/guides';
import { BookTree } from './BookTree';
import { OnThisPage } from './OnThisPage';

type Props = {
  deck: string;
  /** The entry of the tree that this page is: 'lists', 'play', 'matchups' or the id of an opponent. */
  current: string;
  headings: Heading[];
  children: ReactNode;
};

/** A page of the playbook: the deck's tree on the left, the page, and its headings on the right. */
export function Book({ deck: id, current, headings, children }: Props) {
  const deck = getDeck(id);
  const written = writtenFor(id);
  return (
    <div className="book">
      <BookTree
        id={id}
        name={deck.name}
        current={current}
        canPlay={!!deckGuide(id)}
        opponents={[...deck.vs]
          .sort((a, b) => b.share - a.share)
          .map((m) => ({ id: m.id, name: m.name, win: m.win, n: m.n, guide: written.has(m.id) }))}
      />
      <article>{children}</article>
      <OnThisPage headings={headings} />
    </div>
  );
}
