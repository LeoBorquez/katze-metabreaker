'use client';

import Link from 'next/link';
import { useState } from 'react';
import { pct, vsUrl } from '@/lib/format';
import type { DeckSummary } from '@/lib/types';
import { Track } from './MatchupMap';
import { DeckLink } from './Sprite';

export function MatchupPicker({ decks }: { decks: DeckSummary[] }) {
  const [foe, setFoe] = useState(decks[0]!.id);
  const [me, setMe] = useState('');
  const names = [...decks].sort((a, b) => a.name.localeCompare(b.name));
  const foeName = decks.find((d) => d.id === foe)!.name;
  const rows = decks
    .filter((d) => !me || d.id === me)
    .flatMap((d) => d.vs.filter((m) => m.id === foe).map((m) => ({ d, m })))
    .sort((a, b) => b.m.win - a.m.win);
  const select = (label: string, value: string, set: (id: string) => void, any?: string) => (
    <label className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {any && <option value="">{any}</option>}
        {names.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <div className="flex flex-wrap gap-x-8 gap-y-4 text-lg">
        {select('I want to beat', foe, setFoe)}
        {select('and I play', me, setMe, 'Any deck')}
      </div>
      <p className="mt-4 text-quiet" aria-live="polite">
        {rows.length === 0
          ? me === foe
            ? 'That is the same deck twice. Pick another one.'
            : `These two have met fewer than 10 times. Set "and I play" to Any deck to see who beats ${foeName}.`
          : me
            ? ''
            : `${rows.length} decks, best against ${foeName} first`}
      </p>
      {rows.length > 0 && (
        <table className="data max-w-4xl">
          <thead>
            <tr>
              <th scope="col">Your deck</th>
              <th scope="col" className="hidden w-1/3 sm:table-cell">
                Likely range, line at 50%
              </th>
              <th scope="col" className="num">
                Win rate
              </th>
              <th scope="col" className="num hidden sm:table-cell">
                Matches
              </th>
              <th scope="col">
                <span className="sr-only">Guide</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ d, m }) => (
              <tr key={d.id}>
                <td>
                  <DeckLink id={d.id} name={d.name} />
                </td>
                <td className="hidden sm:table-cell">
                  <Track m={m} />
                </td>
                <td className="num figure">{pct(m.win)}</td>
                <td className="num hidden sm:table-cell">{m.n}</td>
                <td className="text-right">
                  <Link
                    href={vsUrl(d.id, foe)}
                    prefetch={false}
                    aria-label={`How to beat ${foeName} with ${d.name}`}
                  >
                    How to win
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
