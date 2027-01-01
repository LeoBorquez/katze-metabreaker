import Link from 'next/link';
import { getDeck, getSite } from '@/lib/data';
import { longDate, margin, pct, rating, verdict, vsUrl } from '@/lib/format';
import { matchupGuide } from '@/lib/guides';

/** The written matchups of a deck, most popular opponent first. The numbers are from the newest data. */
export function GuideMatchups({ id }: { id: string }) {
  const { first, last } = getSite();
  const rows = getDeck(id)
    .vs.flatMap((m) => {
      const guide = matchupGuide(id, m.id);
      return guide ? [{ ...m, goal: guide.goal }] : [];
    })
    .sort((a, b) => b.share - a.share);
  return (
    <section id="matchups" className="guide">
      <h2>Matchups</h2>
      <p>
        Results from {longDate(first)} to {longDate(last)}, updated every day. The most popular
        opponent comes first.
      </p>
      <div className="scroll">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Opponent</th>
              <th scope="col">Win rate</th>
              <th scope="col">Rating</th>
              <th scope="col">Goal</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td>
                  <Link href={vsUrl(id, m.id)}>{m.name}</Link>
                </td>
                <td className="whitespace-nowrap">
                  <span
                    className={`figure ${verdict(m.win, m.n).side}`}
                    style={{ color: 'var(--c)' }}
                  >
                    {pct(m.win)}
                  </span>{' '}
                  <span className="text-quiet">±{Math.round(100 * margin(m.win, m.n))}</span>
                </td>
                <td className="whitespace-nowrap">{rating(m.win, m.n).name}</td>
                <td>{m.goal}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
