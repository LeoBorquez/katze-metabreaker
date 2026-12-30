import type { Metadata } from 'next';
import { DeckList } from '@/components/DeckList';
import { MatchupMap, MatchupRows } from '@/components/MatchupMap';
import { DeckLink, Sprite } from '@/components/Sprite';
import { getDeck, getSavedList, getSite } from '@/lib/data';
import { byKind, cardUrl, joinNames, longDate, pct, signed } from '@/lib/format';
import type { Tech } from '@/lib/types';

type Props = { params: { id: string } };

export const generateStaticParams = () => getSite().decks.map(({ id }) => ({ id }));
export const generateMetadata = ({ params }: Props): Metadata => ({
  title: getDeck(params.id).name,
});

function TechTable({ title, note, items }: { title: string; note: string; items: Tech[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3>{title}</h3>
      <p className="note">{note}</p>
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Card</th>
            <th scope="col" className="num">
              Effect
            </th>
            <th scope="col" className="num">
              In lists
            </th>
            <th scope="col" className="num">
              Players
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((t) => (
            <tr key={t.card}>
              <td>{t.card}</td>
              <td className="num whitespace-nowrap">
                {signed(t.lift)} <span className="text-quiet">±{(200 * t.se).toFixed(0)}</span>
              </td>
              <td className="num">{pct(t.share)}</td>
              <td className="num">{t.players}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DeckPage({ params }: Props) {
  const deck = getDeck(params.id);
  const saved = getSavedList(params.id);
  const { staples, tryout, doubt } = deck.tech;
  const anyHelped = deck.advice.some((a) => a.helped.length > 0);
  const hasTech = staples.length + tryout.length + doubt.length > 0;
  return (
    <div className="split">
      <div>
        <div className="intro">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <Sprite id={deck.id} scale={3} />
            <h1>{deck.name}</h1>
          </div>
          <p className="lead">
            Wins {pct(deck.win, 1)} of {deck.n.toLocaleString('en-US')} matches.{' '}
            {pct(deck.share, 1)} of players bring it.
            {deck.weak && ` Most of its Pokémon are weak to ${deck.weak}.`}
          </p>
        </div>
        <div className="card-frame">
          <MatchupMap id={deck.id} name={deck.name} vs={deck.vs} />
        </div>

        <section>
          <h2>Matchups to fix first</h2>
          {deck.advice.length === 0 ? (
            <p className="note">No matchup is clearly losing with the matches played so far.</p>
          ) : (
            <>
              <p className="note">
                Losing matchups, starting with the ones that cost the most wins because the opponent
                is popular.
              </p>
              <div className="scroll">
                <table className="data">
                  <thead>
                    <tr>
                      <th scope="col">Opponent</th>
                      <th scope="col" className="num">
                        Win rate
                      </th>
                      <th scope="col">Weak to</th>
                      <th scope="col">Attackers of that type in other decks</th>
                      {anyHelped && <th scope="col">Cards that helped {deck.name} here</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {deck.advice.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <DeckLink id={a.id} name={a.name} />
                        </td>
                        <td className="num whitespace-nowrap">
                          {pct(a.win)} of {a.n}
                        </td>
                        <td>{a.weak ?? 'Mixed'}</td>
                        <td>{joinNames(a.attackers.map((x) => x.name)) || 'None found'}</td>
                        {anyHelped && (
                          <td>
                            {joinNames(a.helped.map((h) => `${h.card} (${signed(h.lift)})`)) ||
                              'Not enough matches'}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {hasTech && (
          <section>
            <h2>Cards that change results</h2>
            <p className="note">
              Effect is the win rate of lists with the card minus lists without it, in percentage
              points, adjusted for opponents. It shows what winning lists have in common, not proof
              that the card is the reason.
            </p>
            <div className="mt-6 grid gap-x-12 gap-y-10 lg:grid-cols-2 min-[1600px]:grid-cols-3">
              <TechTable
                title="Worth a try"
                note="Few lists play these, and they do better."
                items={tryout}
              />
              <TechTable title="Think twice" note="Lists with these do worse." items={doubt} />
              <TechTable
                title="Keep"
                note="Most lists play these. The ones that don't do worse."
                items={staples}
              />
            </div>
          </section>
        )}

        {saved && (
          <section id="list">
            <h2>The list I&apos;m working on</h2>
            <p className="note">
              {saved.summary} Updated {longDate(saved.updated)}.
            </p>
            <div className="mt-6">
              <DeckList cards={saved.cards} />
            </div>
            <h3 className="mt-8">Why these cards</h3>
            <ul className="mt-1 max-w-prose list-disc space-y-1 pl-5">
              {saved.why.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
            {saved.changes && (
              <>
                <h3 className="mt-6">
                  Changes from the <a href={saved.changes.from}>starting list</a>
                </h3>
                <p className="mt-1 max-w-prose">
                  Out: {saved.changes.out.map(([n, c]) => `${n} ${c}`).join(', ')}.
                </p>
                <p className="mt-1 max-w-prose">
                  In: {saved.changes.in.map(([n, c]) => `${n} ${c}`).join(', ')}.
                </p>
              </>
            )}
          </section>
        )}

        {deck.lists.length > 0 && (
          <section>
            <h2>Best recent results</h2>
            {deck.lists.map((l, i) => (
              <details key={`${l.eventId}-${i}`}>
                <summary>
                  {l.wins} wins, {l.losses} losses{l.ties > 0 && `, ${l.ties} ties`} at {l.event}
                  <span className="text-quiet">
                    {' '}
                    {l.placing && `Place ${l.placing} of ${l.players}, `}
                    {longDate(l.date)}
                  </span>
                </summary>
                <div className="pb-6 pt-3">
                  <DeckList cards={l.cards} />
                  <p className="mt-3 text-sm">
                    <a href={`https://play.limitlesstcg.com/tournament/${l.eventId}/standings`}>
                      Tournament on Limitless
                    </a>
                  </p>
                </div>
              </details>
            ))}
          </section>
        )}
      </div>
      <div className="reference">
        <section>
          <h2>Week by week</h2>
          <div className="scroll">
            <table className="data max-w-xl">
              <thead>
                <tr>
                  <th scope="col">Week of</th>
                  <th scope="col" className="num">
                    Players
                  </th>
                  <th scope="col" className="num">
                    Win rate
                  </th>
                  <th scope="col" className="num">
                    Matches
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...deck.weeks].reverse().map((w) => (
                  <tr key={w.start}>
                    <td>{longDate(w.start)}</td>
                    <td className="num">{pct(w.share, 1)}</td>
                    <td className="num">{pct(w.win, 1)}</td>
                    <td className="num">{w.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2>Every matchup</h2>
          <p className="note">Opponents with 10 or more matches.</p>
          <MatchupRows vs={deck.vs} />
        </section>

        <section>
          <h2>What lists play</h2>
          <p className="note">
            Share of lists with the card, and the average number of copies in those lists.
          </p>
          <div className="mt-4 grid gap-x-12 gap-y-8 lg:grid-cols-2">
            {byKind(deck.cards)
              .filter((g) => g.cards.length)
              .map((g) => (
                <div key={g.label}>
                  <h3>{g.label}</h3>
                  <table className="data">
                    <thead>
                      <tr>
                        <th scope="col">Card</th>
                        <th scope="col" className="num">
                          In lists
                        </th>
                        <th scope="col" className="num">
                          Copies
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.cards.map((c) => (
                        <tr key={c.name}>
                          <td>
                            <a href={cardUrl(c.ref)}>{c.name}</a>
                          </td>
                          <td className="num">{pct(c.share)}</td>
                          <td className="num">{c.avg.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}
