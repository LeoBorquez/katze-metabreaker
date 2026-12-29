'use client';

import Link from 'next/link';
import { useState } from 'react';
import { pct } from '@/lib/format';
import type { DeckSummary } from '@/lib/types';
import { MatchupMap } from './MatchupMap';

export function MetaExplorer({ decks }: { decks: DeckSummary[] }) {
  const [id, setId] = useState(decks[0]!.id);
  const deck = decks.find((d) => d.id === id) ?? decks[0]!;
  return (
    <section className="card-frame" aria-label="Matchup map">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <p aria-live="polite">
          <strong>{deck.name}</strong> wins {pct(deck.win, 1)} of {deck.n.toLocaleString('en-US')}{' '}
          matches. <Link href={`/decks/${deck.id}/`}>How to improve it</Link>
        </p>
        <label className="flex min-w-0 max-w-full items-center gap-2">
          Deck
          <select value={deck.id} onChange={(e) => setId(e.target.value)}>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <MatchupMap
        name={deck.name}
        vs={deck.vs}
        onPick={(next) => decks.some((d) => d.id === next) && setId(next)}
      />
    </section>
  );
}
