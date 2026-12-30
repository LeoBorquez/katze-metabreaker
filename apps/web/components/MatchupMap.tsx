'use client';

import Link from 'next/link';
import type { MouseEvent } from 'react';
import { margin, pct, vars, verdict, vsUrl } from '@/lib/format';
import { along, CENTER_SCALE, layout, percent, WIDE, WIDTH } from '@/lib/layout';
import { arrange } from '@/lib/sprites';
import type { Matchup } from '@/lib/types';
import { DeckLink, SCALE, Sprite } from './Sprite';

const TICKS = [0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75];
const SHOWN = 16;
const HEAD = 60;
const FOOT = 48;

type Props = { id: string; name: string; vs: Matchup[]; onPick?: (id: string) => void };

/**
 * A battle court seen from above. The deck stands in the middle and its opponents stand left or right
 * of it by win rate. The center circle is as wide as an even matchup, 45% to 55%.
 */
export function MatchupMap({ id, name, vs, onPick }: Props) {
  const shown = vs
    .filter((m) => m.n >= 20)
    .sort((a, b) => b.share - a.share)
    .slice(0, SHOWN);
  const court = layout(id, name, shown);
  const wide = layout(id, name, shown, WIDE);
  const middle = {
    id,
    name,
    scale: CENTER_SCALE,
    opponent: null,
    x: 0.5,
    y: 0,
    wideX: 0.5,
    wideY: 0,
  };
  // Ordered by id, so that a deck keeps its element and walks to its new place when the pick changes.
  const all = [
    middle,
    ...court.nodes.map((n, i) => {
      const w = wide.nodes[i]!;
      return { ...n, opponent: n, x: n.x / WIDTH, wideX: w.x / WIDE, wideY: w.y };
    }),
  ].sort((a, b) => (a.id < b.id ? -1 : 1));
  const rem = (px: number) => `${px / 16}rem`;
  const ground = (y: number) => rem(y - court.top + HEAD);
  const wideGround = (y: number) => rem(y - wide.top + HEAD);
  const pick = (next: string) => (e: MouseEvent) => {
    if (!onPick || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    onPick(next);
  };
  return (
    <figure>
      <div
        className="court hidden min-[1200px]:block"
        role="group"
        aria-label={`Win rate of ${name} against each deck`}
        style={vars({
          tall: rem(court.bottom - court.top + HEAD + FOOT),
          'wide-tall': rem(wide.bottom - wide.top + HEAD + FOOT),
          y: ground(0),
          'wide-y': wideGround(0),
        })}
      >
        <div aria-hidden="true">
          {TICKS.map((t) => (
            <div
              key={t}
              className={t === 0.5 ? 'tick half' : 'tick'}
              style={{ left: percent(along(t)) }}
            >
              <span>{t === 0.25 ? '25% or less' : t === 0.75 ? '75% or more' : pct(t)}</span>
            </div>
          ))}
          <div className="circle" style={{ width: percent(along(0.55) - along(0.45)) }} />
          <p className="side left-5">Beat {name}</p>
          <p className="side right-5">Lose to {name}</p>
        </div>
        <ul>
          {all.map((d) => {
            const o = d.opponent;
            const v = o && verdict(o.win, o.n);
            const body = (
              <>
                <Sprite id={d.id} scale={d.scale} />
                <span className={`platform ${v ? `${v.side} ${v.sure ? '' : 'unsure'}` : ''}`} />
                <span className="name">{d.name}</span>
                {o && <span className="rate">{pct(o.win)}</span>}
              </>
            );
            return (
              <li
                key={d.id}
                className={`stand ${o ? '' : 'middle'} ${SCALE[d.scale]}`}
                style={vars({
                  h: arrange(d.id).h,
                  x: percent(d.x),
                  y: ground(d.y),
                  'wide-x': percent(d.wideX),
                  'wide-y': wideGround(d.wideY),
                })}
              >
                {o ? (
                  <Link
                    href={`/decks/${d.id}/`}
                    aria-label={`${d.name}: ${pct(o.win)} over ${o.n} matches`}
                    title={`${pct(o.win, 1)} over ${o.n} matches, ${pct(o.share, 1)} of players`}
                    onClick={pick(d.id)}
                  >
                    {body}
                  </Link>
                ) : (
                  <div>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="px-3 pt-2 sm:px-5 min-[1200px]:hidden">
        <MatchupRows id={id} vs={shown} />
      </div>
      <figcaption className="flex flex-wrap gap-x-5 gap-y-1 px-3 py-3 text-sm text-quiet sm:px-5">
        <span>
          <i className="key bad" />
          {name} loses
        </span>
        <span>
          <i className="key even" />
          Even
        </span>
        <span>
          <i className="key good" />
          {name} wins
        </span>
        <span>
          <i className="key even unsure" />
          Hollow: too few matches to be sure
        </span>
        <span className="hidden min-[1200px]:inline">Bigger Pokémon are more popular decks</span>
      </figcaption>
    </figure>
  );
}

const TRACK = { from: 0.1, to: 0.9 };
const onTrack = (win: number) =>
  `${(100 * (Math.max(TRACK.from, Math.min(TRACK.to, win)) - TRACK.from)) / (TRACK.to - TRACK.from)}%`;

/** The win rate as a dot, with a bar for the range it could really be in. The line in the middle is 50%. */
export function Track({ m }: { m: Matchup }) {
  const v = verdict(m.win, m.n);
  const half = margin(m.win, m.n);
  return (
    <span className={`track ${v.side}`} aria-hidden="true">
      <span
        className="range"
        style={{ left: onTrack(m.win - half), right: `calc(100% - ${onTrack(m.win + half)})` }}
      />
      <i className={v.sure ? '' : 'unsure'} style={{ left: onTrack(m.win) }} />
    </span>
  );
}

/** The same numbers as rows, for small screens and for reading exact values. `id` is the deck they belong to. */
export function MatchupRows({ id, vs }: { id: string; vs: Matchup[] }) {
  return (
    <table className="data">
      <thead>
        <tr>
          <th scope="col">Opponent</th>
          <th scope="col" className="hidden w-2/5 sm:table-cell">
            Likely range, line at 50%
          </th>
          <th scope="col" className="num">
            Win rate
          </th>
          <th scope="col" className="num">
            Matches
          </th>
          <th scope="col" className="num hidden sm:table-cell">
            Players
          </th>
        </tr>
      </thead>
      <tbody>
        {[...vs]
          .sort((a, b) => a.win - b.win)
          .map((m) => (
            <tr key={m.id}>
              <td>
                <DeckLink id={m.id} name={m.name} />
                <span className="mt-1 block sm:hidden">
                  <Track m={m} />
                </span>
              </td>
              <td className="hidden sm:table-cell">
                <Track m={m} />
              </td>
              <td className="num figure">
                <Link
                  href={vsUrl(id, m.id)}
                  prefetch={false}
                  aria-label={`${pct(m.win)}, how to beat ${m.name}`}
                >
                  {pct(m.win)}
                </Link>
              </td>
              <td className="num">{m.n}</td>
              <td className="num hidden sm:table-cell">{pct(m.share, 1)}</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}
