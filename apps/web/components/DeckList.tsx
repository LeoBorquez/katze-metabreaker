'use client';

import { useState } from 'react';
import { byKind, listText } from '@/lib/format';
import type { ListCard } from '@/lib/types';
import { CardPictures } from './ListComparison';

/** All 60 cards as pictures, and a button that copies them as text. */
export function DeckList({ cards }: { cards: ListCard[] }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () =>
    navigator.clipboard.writeText(listText(cards)).then(
      () => setState('copied'),
      () => setState('failed'),
    );
  return (
    <div>
      <button type="button" onClick={copy}>
        {state === 'copied' ? 'Copied' : 'Copy list'}
      </button>
      {state === 'failed' && (
        <span className="ml-3 text-sm">
          Your browser blocked copying. Allow it for this site, then try again.
        </span>
      )}
      {byKind(cards).map((g) => (
        <div key={g.label} className="mt-7">
          <h4>
            {g.label}{' '}
            <span className="font-normal text-quiet">
              {g.cards.reduce((n, c) => n + c.count, 0)}
            </span>
          </h4>
          <CardPictures cards={g.cards.map((c) => ({ ...c, total: c.count }))} />
        </div>
      ))}
    </div>
  );
}
