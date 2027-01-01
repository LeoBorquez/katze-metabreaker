'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { bookUrl, many, pct } from '@/lib/format';
import { Sprite } from './Sprite';

const TOP = 8;

export type BookDeck = { id: string; name: string; win: number; share: number; guides: number };

/** A search over every deck. Without a search it shows the most popular ones. */
export function DeckFinder({ decks }: { decks: BookDeck[] }) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);

  const q = text.trim().toLowerCase();
  const found = q ? decks.filter((d) => d.name.toLowerCase().includes(q)) : decks.slice(0, TOP);
  return (
    <>
      <form
        role="search"
        className="finder"
        onSubmit={(e) => {
          e.preventDefault();
          if (q && found[0]) router.push(bookUrl(found[0].id));
        }}
      >
        <input
          ref={input}
          type="search"
          value={text}
          placeholder="Search all decks"
          aria-label="Search all decks"
          onChange={(e) => setText(e.target.value)}
        />
        <kbd aria-hidden="true">/</kbd>
      </form>
      <section>
        <h2 className="text-center" aria-live="polite">
          {!q
            ? `Top ${TOP} decks`
            : found.length
              ? many(found.length, 'deck')
              : 'No deck with that name'}
        </h2>
        {q && !found.length && (
          <p className="note mx-auto text-center">
            Try one Pokémon from the deck, such as Dragapult. Decks with few recent matches have no
            page.
          </p>
        )}
        <ul className="tiles">
          {found.map((d) => (
            <li key={d.id}>
              <Link href={bookUrl(d.id)}>
                <span className="stage">
                  <Sprite id={d.id} scale={2} />
                </span>
                <strong>{d.name}</strong>
                <span>
                  Wins {pct(d.win)}, {pct(d.share, 1)} of players
                </span>
                <span className={d.guides ? 'has-guide' : ''}>
                  {d.guides ? `Full guide, ${d.guides} matchup plans` : 'Best lists and matchups'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
