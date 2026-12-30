'use client';

import { useState } from 'react';
import { cardUrl, pct } from '@/lib/format';
import type { CardInfo } from '@/lib/types';
import { DeckLink } from './Sprite';

const PAGE = 60;
/** Decks named per card, on normal and on wide screens. */
const FEW = 3;
const MANY = 6;

export function CardSearch({ cards }: { cards: CardInfo[] }) {
  const [text, setText] = useState('');
  const [type, setType] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const types = [...new Set(cards.map((c) => c.type).filter((t): t is string => !!t))].sort();
  const q = text.trim().toLowerCase();
  const found = cards.filter(
    (c) => (!q || c.name.toLowerCase().includes(q)) && (!type || c.type === type),
  );
  return (
    <>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2">
          Card name
          <input
            type="search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>
        <label className="flex items-center gap-2">
          Type
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setLimit(PAGE);
            }}
          >
            <option value="">Any</option>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-3 text-quiet" aria-live="polite">
        {found.length
          ? `${found.length} cards`
          : 'No card matches. Try part of the name, or set type to Any.'}
      </p>
      {found.length > 0 && (
        <div className="scroll">
          <table className="data mt-2">
            <thead>
              <tr>
                <th scope="col">Card</th>
                <th scope="col" className="num">
                  In lists
                </th>
                <th scope="col">Type</th>
                <th scope="col">Weak to</th>
                <th scope="col">Decks that play it most</th>
              </tr>
            </thead>
            <tbody>
              {found.slice(0, limit).map((c) => (
                <tr key={c.name}>
                  <td className="whitespace-nowrap">
                    <a href={cardUrl(c.ref)}>{c.name}</a>
                  </td>
                  <td className="num">{pct(c.share, 1)}</td>
                  <td>{c.type}</td>
                  <td>{c.weak}</td>
                  <td>
                    <span className="flex flex-wrap items-center gap-x-5">
                      {c.decks.slice(0, FEW).map((d) => (
                        <DeckLink key={d.id} id={d.id} name={d.name} compact />
                      ))}
                      {c.decks.length > FEW && (
                        <span className="text-quiet min-[1600px]:hidden">
                          and {c.decks.length - FEW} more
                        </span>
                      )}
                      {c.decks.slice(FEW, MANY).map((d) => (
                        <span key={d.id} className="hidden min-[1600px]:block">
                          <DeckLink id={d.id} name={d.name} compact />
                        </span>
                      ))}
                      {c.decks.length > MANY && (
                        <span className="hidden text-quiet min-[1600px]:inline">
                          and {c.decks.length - MANY} more
                        </span>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {found.length > limit && (
        <button type="button" className="mt-5" onClick={() => setLimit(limit + PAGE)}>
          Show more cards
        </button>
      )}
    </>
  );
}
