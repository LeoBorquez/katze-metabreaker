'use client';

import { useState, type KeyboardEvent } from 'react';
import { longDate, many, pct } from '@/lib/format';
import type { BestList } from '@/lib/types';
import { DeckList } from './DeckList';

/** The best lists of a deck, one at a time. */
export function ListTabs({ lists }: { lists: BestList[] }) {
  const [at, setAt] = useState(0);
  const list = lists[at]!;
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = (at + step + lists.length) % lists.length;
    setAt(next);
    e.currentTarget.querySelectorAll('button')[next]!.focus();
  };
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Lists" onKeyDown={move}>
        {lists.map((l, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            id={`list-tab-${i}`}
            aria-selected={i === at}
            aria-controls="list-panel"
            tabIndex={i === at ? 0 : -1}
            onClick={() => setAt(i)}
          >
            List {i + 1} <span className="figure">{pct(l.win)}</span>
          </button>
        ))}
      </div>
      <div id="list-panel" role="tabpanel" aria-labelledby={`list-tab-${at}`} className="mt-5">
        <p className="mb-5">
          {many(list.wins, 'win')}, {list.losses} {list.losses === 1 ? 'loss' : 'losses'}
          {list.ties > 0 && `, ${many(list.ties, 'tie')}`} by {many(list.players, 'player')} in{' '}
          {many(list.runs, 'tournament')}.{' '}
          {list.best.placing
            ? `Best finish: place ${list.best.placing} of ${list.best.players} at `
            : 'Played at '}
          <a href={`https://play.limitlesstcg.com/tournament/${list.best.eventId}/standings`}>
            {list.best.event}
          </a>
          , {longDate(list.best.date)}.
        </p>
        <DeckList key={at} cards={list.cards} />
      </div>
    </>
  );
}
