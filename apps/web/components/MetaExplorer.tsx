'use client';

import Link from 'next/link';
import { useState } from 'react';
import { pct } from '@/lib/format';
import type { DeckSummary } from '@/lib/types';
import { MatchupMap } from './MatchupMap';
import { Sprite } from './Sprite';

const ROSTER = 18;

export function MetaExplorer({ decks }: { decks: DeckSummary[] }) {
  const [id, setId] = useState(decks[0]!.id);
  const deck = decks.find((d) => d.id === id) ?? decks[0]!;
  return (
    <section className="card-frame" aria-label="Matchup map">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-3 pt-3 sm:px-5 sm:pt-4">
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
      <div className="roster" role="group" aria-label="Most popular decks">
        {decks.slice(0, ROSTER).map((d) => (
          <button
            key={d.id}
            type="button"
            title={d.name}
            aria-label={d.name}
            aria-pressed={d.id === deck.id}
            onClick={() => setId(d.id)}
          >
            <Sprite id={d.id} />
          </button>
        ))}
      </div>
      <MatchupMap
        id={deck.id}
        name={deck.name}
        vs={deck.vs}
        onPick={(next) => decks.some((d) => d.id === next) && setId(next)}
      />
    </section>
  );
}
