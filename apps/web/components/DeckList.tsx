'use client';

import { useState } from 'react';
import { byKind, cardUrl, listText } from '@/lib/format';
import type { ListCard } from '@/lib/types';

/** With `base`, cards this list plays more or fewer of than that one are marked. */
export function DeckList({ cards, base }: { cards: ListCard[]; base?: ListCard[] }) {
  const change = (c: ListCard) => c.count - (base?.find((b) => b.name === c.name)?.count ?? 0);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () =>
    navigator.clipboard.writeText(listText(cards)).then(
      () => setState('copied'),
      () => setState('failed'),
    );
  return (
    <div>
      <div className="grid gap-x-10 gap-y-5 sm:grid-cols-3">
        {byKind(cards).map((g) => (
          <div key={g.label}>
            <h4>
              {g.label} ({g.cards.reduce((n, c) => n + c.count, 0)})
            </h4>
            <ul className="mt-1">
              {g.cards.map((c) => (
                <li key={c.name} className="flex gap-2">
                  <span className="w-4 text-right tabular-nums">{c.count}</span>
                  <a href={cardUrl(c.ref)} title={c.ref.replace('/', ' ')}>
                    {c.name}
                  </a>
                  {base && change(c) !== 0 && (
                    <span
                      className="changed"
                      title={`${change(c) > 0 ? 'More' : 'Fewer'} than list 1`}
                    >
                      {change(c) === c.count
                        ? 'new'
                        : `${change(c) > 0 ? '+' : '−'}${Math.abs(change(c))}`}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <button type="button" className="mt-5" onClick={copy}>
        {state === 'copied' ? 'Copied' : 'Copy list'}
      </button>
      {state === 'failed' && (
        <span className="ml-3 text-sm">
          Your browser blocked copying. Select the list and copy it by hand.
        </span>
      )}
    </div>
  );
}
