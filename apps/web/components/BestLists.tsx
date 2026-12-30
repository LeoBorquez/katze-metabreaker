'use client';

import { longDate, many, pct } from '@/lib/format';
import { toggle } from '@/lib/toggle';
import type { BestList, ListCard } from '@/lib/types';
import { DeckList } from './DeckList';
import { Fold } from './Fold';
import { ListComparison } from './ListComparison';

const COUNT = ['', 'The best list', 'The 2 best lists', 'The 3 best lists'];

type Props = { lists: BestList[]; usual: number; mine?: ListCard[] };

export function BestLists({ lists, usual, mine }: Props) {
  if (!lists.length) return null;
  const compared = [
    ...lists.map((l, i) => ({ label: `List ${i + 1}`, cards: l.cards })),
    ...(mine ? [{ label: 'The list I’m working on', cards: mine }] : []),
  ];
  return (
    <>
      <Fold id="best" title={COUNT[lists.length]!} open>
        <p className="note">
          Exact 60 cards, with every tournament they were played in added up. More matches count for
          more, and near copies are left out. The whole deck wins {pct(usual)}. Good players are
          part of a list&apos;s record, so expect less than it shows.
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
                    <a
                      href={`https://play.limitlesstcg.com/tournament/${l.best.eventId}/standings`}
                    >
                      {l.best.event}
                    </a>
                    , {longDate(l.best.date)}.
                  </p>
                  <div className="mt-5">
                    <DeckList cards={l.cards} />
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </Fold>
      {compared.length > 1 && <ListComparison lists={compared} />}
    </>
  );
}
