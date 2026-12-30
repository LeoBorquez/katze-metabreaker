import type { Metadata } from 'next';
import Link from 'next/link';
import { DeckLink, Sprite } from '@/components/Sprite';
import { getSite } from '@/lib/data';
import { pct, vsUrl } from '@/lib/format';

export const metadata: Metadata = { title: 'Matchups' };

/** Rarer decks have too few matches to fill a row. The stylesheet hides the last 8 on small screens. */
const SIZE = 28;
const MIN_MATCHES = 20;

export default function MatchupsPage() {
  const decks = getSite().decks.slice(0, SIZE);
  return (
    <>
      <div className="intro">
        <h1>Who beats whom</h1>
        <p className="lead">
          Read across: each row shows how often that deck wins against the deck in the column. Blank
          means fewer than {MIN_MATCHES} matches. Open a number to see how to win that matchup.
        </p>
      </div>
      <div className="scroll matrix-box">
        <table className="matrix">
          <thead>
            <tr>
              <td />
              {decks.map((d) => (
                <th key={d.id} scope="col">
                  <span className="head" title={d.name}>
                    <Sprite id={d.id} />
                    <span className="sr-only">{d.name}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {decks.map((row) => (
              <tr key={row.id}>
                <th scope="row">
                  <DeckLink id={row.id} name={row.name} />
                </th>
                {decks.map((col) => {
                  const m = row.vs.find((v) => v.id === col.id && v.n >= MIN_MATCHES);
                  if (!m) return <td key={col.id} />;
                  const strength = Math.min(Math.abs(m.win - 0.5) / 0.25, 1) * 55;
                  return (
                    <td
                      key={col.id}
                      title={`${row.name} against ${col.name}: ${pct(m.win, 1)} over ${m.n} matches`}
                      style={{
                        background: `color-mix(in oklab, var(--${m.win < 0.5 ? 'bad' : 'good'}) ${strength.toFixed(0)}%, var(--cell))`,
                      }}
                    >
                      <Link href={vsUrl(row.id, col.id)} prefetch={false}>
                        {Math.round(m.win * 100)}
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-quiet">
        <i className="key good" />
        Row deck wins <i className="key bad ml-5" />
        Row deck loses. Stronger color means further from 50%.
      </p>
    </>
  );
}
