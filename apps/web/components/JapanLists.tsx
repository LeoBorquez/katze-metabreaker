'use client';

import Link from 'next/link';
import { compare } from '@/lib/compare';
import { longDate, many, ordinal, pct } from '@/lib/format';
import { toggle } from '@/lib/toggle';
import type { Deck, JapanList, ListCard } from '@/lib/types';
import { DeckList } from './DeckList';
import { Fold } from './Fold';
import { CardPictures } from './ListComparison';

/** What to change in our best online list to get this one. */
function Changes({ from, to }: { from: ListCard[]; to: ListCard[] }) {
  const { base, extras } = compare([from, to]);
  const same = base.reduce((n, c) => n + c.count, 0);
  if (same === 60) return <p>The same 60 cards as list 1 above.</p>;
  return (
    <>
      <p className="max-w-prose">
        {same} of the 60 cards are the same as in list 1 above. To get from there to this list:
      </p>
      <h4 className="mt-5 text-lg">Take out</h4>
      <CardPictures cards={extras[0]!} />
      <h4 className="mt-6 text-lg">Put in</h4>
      <CardPictures cards={extras[1]!} added />
    </>
  );
}

const source = (l: JapanList) => `https://limitlesstcg.com/decks/list/jp/${l.listId}`;

/** Top City League lists, each compared with the best online list when there is one. */
export function JapanLists({ japan, best }: { japan: Deck['japan']; best?: ListCard[] }) {
  if (!japan?.lists.length) return null;
  return (
    <Fold id="japan" title="What Japan plays" hint={many(japan.lists.length, 'list')}>
      <p className="note">
        This deck took {many(japan.spots, 'top 16 spot')} in Japanese City Leagues (
        {pct(japan.share, 1)} of all) and won {many(japan.wins, 'event')}. These are its best
        finishes, before Japan got cards that aren&apos;t out in English.{' '}
        <Link href="/japan/">All decks in Japan</Link>
      </p>
      <div className="mt-5">
        {japan.lists.map((l) => (
          <details key={l.listId} name="japan-list" className="best">
            <summary onClick={toggle}>
              <span className="figure">{ordinal(l.placing)}</span>
              <span>
                <strong>{l.city}</strong> <span className="text-quiet">{longDate(l.date)}</span>
              </span>
            </summary>
            <div className="pb-8 pt-2">
              {best && <Changes from={best} to={l.cards} />}
              <h4 className="mb-3 mt-8 text-lg">The full list</h4>
              <DeckList cards={l.cards} />
              <p className="note mt-4">
                <a href={source(l)}>See it on Limitless</a>
              </p>
            </div>
          </details>
        ))}
      </div>
    </Fold>
  );
}
