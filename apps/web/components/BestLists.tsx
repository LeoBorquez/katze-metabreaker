'use client';

import type { MouseEvent } from 'react';
import { longDate, pct } from '@/lib/format';
import type { BestList, ListCard } from '@/lib/types';
import { DeckList } from './DeckList';
import { ListComparison } from './ListComparison';

const COUNT = ['', 'The best list', 'The 2 best lists', 'The 3 best lists'];
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Closing a list above would pull the clicked one off the screen, so scroll by as much as it moved. */
function toggle(e: MouseEvent<HTMLElement>) {
  const list = e.currentTarget.parentElement as HTMLDetailsElement;
  e.preventDefault();
  const before = list.getBoundingClientRect().top;
  list.open = !list.open;
  window.scrollBy({ top: list.getBoundingClientRect().top - before, behavior: 'instant' });
}

type Props = { lists: BestList[]; usual: number; mine?: ListCard[] };

export function BestLists({ lists, usual, mine }: Props) {
  if (!lists.length) return null;
  const compared = [
    ...lists.map((l, i) => ({ label: `List ${i + 1}`, cards: l.cards })),
    ...(mine ? [{ label: 'Mine', cards: mine }] : []),
  ];
  return (
    <section id="best">
      <h2>{COUNT[lists.length]}</h2>
      <p className="note">
        Exact 60 cards, with every tournament they were played in added up. More matches count for
        more, and near copies are left out. The whole deck wins {pct(usual)}. Good players are part
        of a list&apos;s record, so expect less than it shows.
      </p>
      <div className="mt-5">
        {lists.map((l, i) => {
          const n = l.wins + l.losses + l.ties;
          return (
            // Sharing a name makes the browser close the open list when another one opens.
            <details key={i} name="best-list" className="best" open={i === 0}>
              <summary onClick={toggle}>
                <span className="rank">{i + 1}</span>
                <span className="figure">{pct(l.win)}</span>
                <span>
                  <strong>
                    {many(l.wins, 'win')}, {l.losses} {l.losses === 1 ? 'loss' : 'losses'}
                    {l.ties > 0 && `, ${many(l.ties, 'tie')}`}
                  </strong>{' '}
                  <span className="text-quiet">
                    {many(l.players, 'player')}, {many(l.runs, 'tournament')}
                    {n < 20 && ', few matches'}
                  </span>
                </span>
              </summary>
              <div className="pb-8 pt-2">
                <p className="max-w-prose">
                  {l.best.placing
                    ? `Best finish: place ${l.best.placing} of ${l.best.players} at `
                    : 'Played at '}
                  <a href={`https://play.limitlesstcg.com/tournament/${l.best.eventId}/standings`}>
                    {l.best.event}
                  </a>
                  , {longDate(l.best.date)}.
                </p>
                <div className="mt-5">
                  <DeckList cards={l.cards} base={i > 0 ? lists[0]!.cards : undefined} />
                </div>
              </div>
            </details>
          );
        })}
      </div>
      {compared.length > 1 && <ListComparison lists={compared} />}
    </section>
  );
}
