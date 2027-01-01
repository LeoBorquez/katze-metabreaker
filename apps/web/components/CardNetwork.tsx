'use client';

import { useState } from 'react';
import { cardUrl, pct, vars } from '@/lib/format';
import { network } from '@/lib/links';
import type { CardLink, HowToWin, Idea } from '@/lib/types';

type Props = { me: string; foe: string; data: HowToWin };

/** Every card that matters in a matchup, joined to the cards it matters against. */
export function CardNetwork({ me, foe, data }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const { left, right, lines } = network(data);
  const rows = Math.max(left.length, right.length);
  // Heights are in rows. The shorter side is centered.
  const y = (side: string[], name: string) => side.indexOf(name) + 0.5 + (rows - side.length) / 2;
  const ideas = new Set(data.ideas.map((i) => i.card));
  const [side, card] = picked?.split('|') ?? [];
  const isOn = (l: (typeof lines)[number]) =>
    !picked || (side === 'left' ? l.from === card : l.to === card);
  const near = (at: string, name: string) =>
    !picked ||
    picked === `${at}|${name}` ||
    lines.some((l) => isOn(l) && (at === 'left' ? l.from : l.to) === name);

  const column = (at: 'left' | 'right', names: string[]) => (
    <ul className={at}>
      {names.map((name) => (
        <li key={name} style={vars({ y: y(names, name) })}>
          <button
            type="button"
            aria-pressed={picked === `${at}|${name}`}
            className={`${at === 'left' && ideas.has(name) ? 'idea' : ''} ${near(at, name) ? '' : 'dim'}`}
            onClick={() => setPicked(picked === `${at}|${name}` ? null : `${at}|${name}`)}
          >
            {name}
          </button>
        </li>
      ))}
    </ul>
  );

  /** With a card picked, only the sentences about it stay bright. */
  const about = (l: CardLink, owner: 'left' | 'right') =>
    !picked || (side === owner ? l.card === card : l.to.includes(card!));
  const list = (links: (CardLink | Idea)[], owner: 'left' | 'right') => (
    <ul className="reasons">
      {links.map((l) => (
        <li key={l.card} className={about(l, owner) ? '' : 'dim'}>
          <a href={cardUrl(data.refs[l.card] ?? '')}>{l.card}</a>
          <p>
            {l.text}
            {'share' in l && (
              <span className="text-quiet">
                {' '}
                {l.share >= 0.005
                  ? `${pct(l.share)} of ${me} lists play it.`
                  : `Almost no ${me} list plays it.`}
              </span>
            )}
          </p>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="versus">
      <section id="connect">
        <h2>How the cards connect</h2>
        <p className="note">Pick a card to see only its links.</p>
        <div className="mt-6 flex justify-between gap-4 font-display text-3xl leading-none">
          <p>{me}</p>
          <p className="text-right">{foe}</p>
        </div>
        <div className="network" style={vars({ rows })}>
          <svg viewBox={`0 0 100 ${rows}`} preserveAspectRatio="none" aria-hidden="true">
            {lines.map((l) => {
              // A line each way between the same two cards would hide one of them.
              const shift = lines.some((o) => o !== l && o.from === l.from && o.to === l.to)
                ? l.kind === 'bad'
                  ? 0.09
                  : -0.09
                : 0;
              const a = y(left, l.from) + shift;
              const b = y(right, l.to) + shift;
              return (
                <path
                  key={`${l.kind}${l.from}|${l.to}`}
                  className={`${l.kind} ${isOn(l) ? '' : 'dim'}`}
                  d={`M0 ${a}C45 ${a} 55 ${b} 100 ${b}`}
                />
              );
            })}
          </svg>
          {column('left', left)}
          {column('right', right)}
        </div>
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-quiet">
          <span>
            <i className="key good" />
            Helps {me}
          </span>
          <span>
            <i className="key bad" />
            Helps {foe}
          </span>
          {data.ideas.length > 0 && (
            <span>
              <i className="key good unsure" />
              Dashed: a card {me} could add
            </span>
          )}
        </p>
      </section>

      <div className="grid gap-x-12 gap-y-14 min-[900px]:grid-cols-2 min-[1600px]:grid-cols-1 min-[2400px]:grid-cols-2">
        <section id="helps">
          <h2>What helps you</h2>
          {data.help.length > 0 ? (
            list(data.help, 'left')
          ) : (
            <p className="note">
              None of the usual {me} cards has a special answer to {foe}.
            </p>
          )}
        </section>
        <section id="watch">
          <h2>What to watch for</h2>
          {data.risk.length > 0 ? (
            list(data.risk, 'right')
          ) : (
            <p className="note">
              None of the usual {foe} cards has a special answer to {me}.
            </p>
          )}
        </section>
        {data.ideas.length > 0 && (
          <section id="add">
            <h2>Cards you could add</h2>
            {list(data.ideas, 'left')}
          </section>
        )}
      </div>
    </div>
  );
}
