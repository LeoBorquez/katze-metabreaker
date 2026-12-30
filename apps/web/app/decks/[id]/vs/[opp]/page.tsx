import type { Metadata } from 'next';
import Link from 'next/link';
import { CardNetwork } from '@/components/CardNetwork';
import { PrizeRoute } from '@/components/PrizeRoute';
import { Sprite } from '@/components/Sprite';
import { getHowToWin, getSite } from '@/lib/data';
import { pct, verdict, vsUrl } from '@/lib/format';

type Props = { params: { id: string; opp: string } };

export const generateStaticParams = () =>
  getSite().decks.flatMap((d) => d.vs.map((m) => ({ id: d.id, opp: m.id })));

function find({ id, opp }: Props['params']) {
  const deck = getSite().decks.find((d) => d.id === id)!;
  return { deck, m: deck.vs.find((v) => v.id === opp)! };
}

export function generateMetadata({ params }: Props): Metadata {
  const { deck, m } = find(params);
  return {
    title: `How to beat ${m.name} with ${deck.name}`,
    description: `${deck.name} wins ${pct(m.win)} of ${m.n} matches against ${m.name}. The cards that decide it.`,
  };
}

export default function HowToWinPage({ params }: Props) {
  const { deck, m } = find(params);
  const data = getHowToWin(deck.id, m.id);
  const v = verdict(m.win, m.n);
  const empty = data.help.length + data.risk.length + data.ideas.length === 0;
  return (
    <>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Sprite id={deck.id} scale={3} />
        <span className="font-display text-4xl leading-none text-quiet">vs</span>
        <Sprite id={m.id} scale={3} />
      </div>
      <h1 className="long mt-5">
        How to beat {m.name} with {deck.name}
      </h1>
      <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xl">
        <span className={`rate-chip ${v.side}`}>{pct(m.win)}</span>
        <span>
          {deck.name} wins {pct(m.win)} of {m.n} matches against {m.name}.
          {!v.sure && ' That could still be luck.'}
        </span>
      </p>
      <PrizeRoute me={deck.name} foe={m.name} data={data} />
      {empty ? (
        <p className="note mt-16 text-lg">
          The usual cards of these decks have no special answer to each other. This matchup comes
          down to how it is played.
        </p>
      ) : (
        <CardNetwork me={deck.name} foe={m.name} data={data} />
      )}
      <section>
        <h2>Keep going</h2>
        <ul className="mt-4 space-y-2">
          <li>
            <Link href={vsUrl(m.id, deck.id)}>
              How to beat {deck.name} with {m.name}
            </Link>
          </li>
          <li>
            <Link href={`/decks/${deck.id}/#best`}>The best {deck.name} lists</Link>
          </li>
          <li>
            <Link href="/how-to-win/">Pick another matchup</Link>
          </li>
        </ul>
        <p className="note mt-8">
          The route and the links are worked out from what the cards say, using the cards that at
          least half of each deck&apos;s lists play. Damage is what is printed, without Tools,
          Supporters or damage to the Bench. The win rate comes from tournaments and doesn&apos;t
          prove that one card is the reason.
        </p>
      </section>
    </>
  );
}
