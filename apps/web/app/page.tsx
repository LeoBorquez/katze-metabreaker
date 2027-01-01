import Link from 'next/link';
import { MetaExplorer } from '@/components/MetaExplorer';
import { DeckLink, Sprite } from '@/components/Sprite';
import { getDeck, getSite, savedListIds } from '@/lib/data';
import { joinNames, pct, signed, verdict } from '@/lib/format';

export default function HomePage() {
  const { decks } = getSite();
  const top = decks[0]!;
  const threats = top.vs
    .filter(
      (m) =>
        m.n >= 20 &&
        m.share >= 0.01 &&
        verdict(m.win, m.n).side === 'bad' &&
        verdict(m.win, m.n).sure,
    )
    .sort((a, b) => a.win - b.win)
    .slice(0, 3);
  const saved = savedListIds().map(getDeck);
  return (
    <div className="split home">
      <div className="stay">
        <div className="hero">
          <h1>{top.name} is the deck to beat</h1>
          <p className="lead">
            {pct(top.share, 1)} of players bring it, more than any other deck, and it wins{' '}
            {pct(top.win, 1)} of its matches.
            {threats.length > 0 &&
              ` ${joinNames(threats.map((t) => t.name))} beat${threats.length === 1 ? 's' : ''} it.`}
          </p>
          <p className="actions">
            <Link href="/playbook/" className="action main">
              Open the playbook
            </Link>
            <Link href={`/playbook/${top.id}/`} className="action">
              See the best {top.name} lists
            </Link>
          </p>
        </div>
        <MetaExplorer decks={decks} />

        {saved.length > 0 && (
          <section>
            <h2>Lists I&apos;m working on</h2>
            <ul className="mt-4 flex flex-wrap gap-4">
              {saved.map((d) => (
                <li key={d.id}>
                  <Link href={`/decks/${d.id}/#list`} className="saved">
                    <Sprite id={d.id} scale={2} />
                    <span>
                      <strong>{d.name}</strong>
                      <span>The deck wins {pct(d.win, 1)} across all lists</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div>
        <section>
          <h2>All decks</h2>
          <p className="note">
            Change compares the last 7 days with the 7 days before, in percentage points. Worst
            matchup needs at least 20 matches.
          </p>
          <div className="scroll">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Deck</th>
                  <th scope="col" className="num">
                    Players
                  </th>
                  <th scope="col" className="num">
                    Change
                  </th>
                  <th scope="col" className="num">
                    Win rate
                  </th>
                  <th scope="col" className="num">
                    Matches
                  </th>
                  <th scope="col">Weak to</th>
                  <th scope="col">Worst matchup</th>
                </tr>
              </thead>
              <tbody>
                {decks.map((d) => {
                  const worst = d.vs.filter((m) => m.n >= 20).sort((a, b) => a.win - b.win)[0];
                  return (
                    <tr key={d.id}>
                      <td className="whitespace-nowrap">
                        <DeckLink id={d.id} name={d.name} />
                      </td>
                      <td className="num">{pct(d.share, 1)}</td>
                      <td className="num">{d.trend === null ? '' : signed(d.trend, 1)}</td>
                      <td className="num figure">{pct(d.win, 1)}</td>
                      <td className="num">{d.n.toLocaleString('en-US')}</td>
                      <td>{d.weak}</td>
                      <td className="whitespace-nowrap">
                        {worst && worst.win < 0.5 && (
                          <span className="flex items-center gap-3">
                            <DeckLink id={worst.id} name={worst.name} />
                            {pct(worst.win)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
