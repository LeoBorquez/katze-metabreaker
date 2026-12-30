'use client';

import type { MouseEvent } from 'react';
import { longDate, pct } from '@/lib/format';
import type { BestList } from '@/lib/types';
import { DeckList } from './DeckList';

const COUNT = ['', 'The best list', 'The 2 best lists', 'The 3 best lists'];
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const cards = (list: [number, string][]) => list.map(([n, c]) => `${n} ${c}`).join(', ');

/** Closing a list above would pull the clicked one off the screen, so scroll by as much as it moved. */
function toggle(e: MouseEvent<HTMLElement>) {
  const list = e.currentTarget.parentElement as HTMLDetailsElement;
  e.preventDefault();
  const before = list.getBoundingClientRect().top;
  list.open = !list.open;
  window.scrollBy({ top: list.getBoundingClientRect().top - before, behavior: 'instant' });
}

export function BestLists({ lists, usual }: { lists: BestList[]; usual: number }) {
  if (!lists.length) return null;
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
                {l.out.length > 0 && (
                  <p className="mt-2 max-w-prose">
                    <strong>From list 1, take out</strong> {cards(l.out)}. <strong>Put in</strong>{' '}
                    {cards(l.in)}.
                  </p>
                )}
                <div className="mt-5">
                  <DeckList cards={l.cards} />
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
