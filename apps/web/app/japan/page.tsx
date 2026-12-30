import type { Metadata } from 'next';
import { DeckLink, Sprite } from '@/components/Sprite';
import { getJapan, getSite } from '@/lib/data';
import { longDate, pct } from '@/lib/format';

export const metadata: Metadata = { title: 'Japan' };

export default function JapanPage() {
  const { first, last, events, spots, decks } = getJapan();
  const online = new Map(getSite().decks.map((d) => [d.id, d]));
  return (
    <>
      <div className="intro">
        <h1>Japan</h1>
        <p className="lead">
          {first && last
            ? `The decks that reached the top 16 of ${events} City Leagues, ${longDate(first)} to ${longDate(last)}.`
            : 'No City Leagues are saved yet.'}
        </p>
        <p className="note">
          These dates are the last two weeks of City Leagues before Japan got a set that isn&apos;t
          out in English. Only the top 16 is published, without match results, so there are no win
          rates from Japan. The last column is from online tournaments.
        </p>
      </div>
      {decks.length > 0 && (
        <section>
          <h2>Top 16 spots by deck</h2>
          <p className="note">
            Popular decks take more spots because more people bring them. Decks with fewer than 5 of
            the {spots.toLocaleString('en-US')} spots are left out. Open a deck to see its lists.
          </p>
          <div className="scroll">
            <table className="data max-w-3xl">
              <thead>
                <tr>
                  <th scope="col">Deck</th>
                  <th scope="col" className="num">
                    Spots
                  </th>
                  <th scope="col" className="num">
                    Share
                  </th>
                  <th scope="col" className="num">
                    Events won
                  </th>
                  <th scope="col" className="num">
                    Online win rate
                  </th>
                </tr>
              </thead>
              <tbody>
                {decks.map((d) => {
                  const here = online.get(d.id);
                  return (
                    <tr key={d.id}>
                      <td>
                        {here ? (
                          <DeckLink id={d.id} name={d.name} />
                        ) : (
                          <span className="deck-link">
                            <span className="slot">
                              <Sprite id={d.id} />
                            </span>
                            <span>{d.name}</span>
                          </span>
                        )}
                      </td>
                      <td className="num">{d.spots}</td>
                      <td className="num">{pct(d.share, 1)}</td>
                      <td className="num">{d.wins}</td>
                      <td className="num">
                        {here ? pct(here.win) : <span className="text-quiet">Few matches</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
