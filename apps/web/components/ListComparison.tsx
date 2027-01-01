import { compare, type ExtraCard } from '@/lib/compare';
import { cardImage, cardUrl } from '@/lib/format';
import type { ListCard } from '@/lib/types';
import { Fold } from './Fold';

export type Labeled = { label: string; cards: ListCard[] };

const size = (cards: ListCard[]) => cards.reduce((n, c) => n + c.count, 0);

/** Card pictures with the number of copies. `added` is for copies on top of the shared ones. */
export function CardPictures({ cards, added }: { cards: ExtraCard[]; added?: boolean }) {
  return (
    <ul className="pictures">
      {cards.map((c) => (
        <li key={c.name}>
          <a href={cardUrl(c.ref)}>
            <span className="picture">
              {/* eslint-disable-next-line @next/next/no-img-element -- a static site has no image server */}
              <img src={cardImage(c.ref)} alt="" loading="lazy" />
              <b>{added && c.total > c.count ? `+${c.count}` : c.count}</b>
            </span>
            {c.name}
          </a>
          {added && c.total > c.count && <span className="block text-quiet">{c.total} in all</span>}
        </li>
      ))}
    </ul>
  );
}

/** What the lists share once, then only the cards each one plays on top of that. */
export function Differences({ lists }: { lists: Labeled[] }) {
  const { base, extras } = compare(lists.map((l) => l.cards));
  const shared = size(base);
  return (
    <>
      <p className="note">
        All {lists.length} lists share the same {shared} cards. Below are only the other{' '}
        {60 - shared} cards of each.
      </p>
      {lists.map((l, i) => (
        <div key={l.label} className="mt-8">
          <h4 className="text-lg">{l.label}</h4>
          <CardPictures cards={extras[i]!} added />
        </div>
      ))}
      <details className="mt-10">
        <summary className="font-bold">Show the {shared} cards they share</summary>
        <CardPictures cards={base} />
      </details>
    </>
  );
}

export function ListComparison({ lists }: { lists: Labeled[] }) {
  const shared = size(compare(lists.map((l) => l.cards)).base);
  return (
    <Fold id="compare" title="What makes each different" hint={`${60 - shared} of 60 cards`}>
      <Differences lists={lists} />
    </Fold>
  );
}
