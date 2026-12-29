'use client';

import Link from 'next/link';
import { pct, verdict } from '@/lib/format';
import { layout, WIDTH, xOf } from '@/lib/layout';
import type { Matchup } from '@/lib/types';

const TICKS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
const SHOWN = 18;

type Props = { name: string; vs: Matchup[]; onPick?: (id: string) => void };

/** One deck in the middle, its opponents placed by win rate. Selecting an opponent moves to that deck. */
export function MatchupMap({ name, vs, onPick }: Props) {
  const { nodes, top, bottom } = layout(
    vs
      .filter((m) => m.n >= 20)
      .sort((a, b) => b.share - a.share)
      .slice(0, SHOWN),
  );
  return (
    <figure>
      <svg
        className="map hidden md:block"
        viewBox={`0 ${top} ${WIDTH} ${bottom - top + 30}`}
        role="group"
        aria-label={`Win rate of ${name} against each deck`}
      >
        {TICKS.map((t) => (
          <g key={t}>
            <line
              x1={xOf(t)}
              x2={xOf(t)}
              y1={top}
              y2={bottom}
              className={t === 0.5 ? 'axis' : 'grid-line'}
            />
            <text x={xOf(t)} y={bottom + 20} className="quiet">
              {t === 0.2 ? '20% or less' : t === 0.8 ? '80% or more' : pct(t)}
            </text>
          </g>
        ))}
        {nodes.map((n) => (
          <line
            key={n.id}
            x1={WIDTH / 2}
            y1={0}
            x2={n.x}
            y2={n.y}
            className={`edge ${verdict(n.win, n.n).side}`}
          />
        ))}
        {nodes.map((n) => {
          const v = verdict(n.win, n.n);
          return (
            <Link
              key={n.id}
              href={`/decks/${n.id}/`}
              className="node"
              aria-label={`${n.name}: ${pct(n.win)} over ${n.n} matches`}
              onClick={(e) => {
                if (!onPick || e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                onPick(n.id);
              }}
            >
              <title>{`${n.name}\n${pct(n.win, 1)} over ${n.n} matches\n${pct(n.share, 1)} of players`}</title>
              <circle cx={n.x} cy={n.y} r={n.r} className={`${v.side} ${v.sure ? '' : 'unsure'}`} />
              <text x={n.x} y={n.y + n.r + 16}>
                {n.name}
              </text>
              <text x={n.x} y={n.y + n.r + 31} className="quiet">
                {pct(n.win)}
              </text>
            </Link>
          );
        })}
        <circle cx={WIDTH / 2} cy={0} r={26} className="center" />
        <text x={WIDTH / 2} y={46} className="center-label">
          {name}
        </text>
      </svg>
      <div className="md:hidden">
        <MatchupRows vs={nodes} />
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-quiet">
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
        <span className="hidden md:inline">Bigger circles are more popular decks</span>
      </figcaption>
    </figure>
  );
}

/** The same numbers as rows, for small screens and for reading exact values. */
export function MatchupRows({ vs }: { vs: Matchup[] }) {
  return (
    <table className="data">
      <thead>
        <tr>
          <th scope="col">Opponent</th>
          <th scope="col" className="num">
            Win rate
          </th>
          <th scope="col" className="num">
            Matches
          </th>
          <th scope="col" className="num">
            Players
          </th>
        </tr>
      </thead>
      <tbody>
        {[...vs]
          .sort((a, b) => a.win - b.win)
          .map((m) => {
            const v = verdict(m.win, m.n);
            return (
              <tr key={m.id}>
                <td>
                  <Link href={`/decks/${m.id}/`}>{m.name}</Link>
                </td>
                <td className="num">
                  <i className={`key ${v.side} ${v.sure ? '' : 'unsure'}`} />
                  {pct(m.win)}
                </td>
                <td className="num">{m.n}</td>
                <td className="num">{pct(m.share, 1)}</td>
              </tr>
            );
          })}
      </tbody>
    </table>
  );
}
