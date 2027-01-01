'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { allMatchupsUrl, bookUrl, pct, playUrl, verdict, vsUrl } from '@/lib/format';
import { Sprite } from './Sprite';

type Opponent = { id: string; name: string; win: number; n: number; guide: boolean };
type Props = {
  id: string;
  name: string;
  current: string;
  /** A guide on how to play the deck exists. */
  canPlay: boolean;
  opponents: Opponent[];
};

export function BookTree({ id, name, current, canPlay, opponents }: Props) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  // The open matchup may be far down the tree.
  useEffect(() => {
    setOpen(false);
    const box = scroller.current!;
    const here = box.querySelector<HTMLElement>('[aria-current="page"]');
    if (here) box.scrollTop = here.offsetTop - box.clientHeight / 2;
  }, [current]);

  const q = text.trim().toLowerCase();
  const found = opponents.filter((o) => o.name.toLowerCase().includes(q));
  const here = (key: string) => (key === current ? ('page' as const) : undefined);
  const rows = (list: Opponent[]) => (
    <ul>
      {list.map((o) => {
        const v = verdict(o.win, o.n);
        return (
          <li key={o.id}>
            <Link href={vsUrl(id, o.id)} prefetch={false} aria-current={here(o.id)}>
              <span className="slot">
                <Sprite id={o.id} />
              </span>
              <span className="grow">{o.name}</span>
              <span className={`win ${v.side}`}>{pct(o.win)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
  const withGuide = found.filter((o) => o.guide);
  const without = found.filter((o) => !o.guide);

  return (
    <aside className="tree" data-open={open}>
      <button
        type="button"
        className="tree-button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Close' : `Everything about ${name}`}
      </button>
      <div ref={scroller} className="tree-body">
        <Link href="/playbook/" className="back">
          All decks
        </Link>
        <p className="root">
          <Sprite id={id} />
          {name}
        </p>
        <nav aria-label={`${name} playbook`}>
          <ul>
            <li>
              <Link href={bookUrl(id)} aria-current={here('lists')}>
                Best lists
              </Link>
            </li>
            <li>
              {canPlay ? (
                <Link href={playUrl(id)} aria-current={here('play')}>
                  How to play
                </Link>
              ) : (
                <span className="missing">How to play, not written yet</span>
              )}
            </li>
            <li>
              <Link href={allMatchupsUrl(id)} aria-current={here('matchups')}>
                Matchup data
              </Link>
              <div className="find">
                <input
                  type="search"
                  value={text}
                  placeholder="Find an opponent"
                  aria-label="Find an opponent"
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
              {withGuide.length > 0 && <p className="group">Written guides</p>}
              {withGuide.length > 0 && rows(withGuide)}
              {without.length > 0 && <p className="group">From the card texts</p>}
              {without.length > 0 && rows(without)}
              {found.length === 0 && (
                <p className="group">No opponent with that name and 10 or more matches.</p>
              )}
            </li>
          </ul>
        </nav>
      </div>
    </aside>
  );
}
