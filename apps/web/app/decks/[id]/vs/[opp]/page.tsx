import type { Metadata } from 'next';
import Link from 'next/link';
import { Book } from '@/components/Book';
import { CardNetwork } from '@/components/CardNetwork';
import { Draft } from '@/components/Draft';
import { Markdown, MarkLegend } from '@/components/Markdown';
import { PrizeRoute } from '@/components/PrizeRoute';
import { Sprite } from '@/components/Sprite';
import { getHowToWin, getSite } from '@/lib/data';
import { margin, pct, rating, verdict, vsUrl } from '@/lib/format';
import { headings, matchupGuide } from '@/lib/guides';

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
    description: `${deck.name} wins ${pct(m.win)} of ${m.n} matches against ${m.name}. The plan and the cards that decide it.`,
  };
}

export default function HowToWinPage({ params }: Props) {
  const { deck, m } = find(params);
  const data = getHowToWin(deck.id, m.id);
  const guide = matchupGuide(deck.id, m.id);
  const v = verdict(m.win, m.n);
  const rated = rating(m.win, m.n);
  const linked = data.help.length + data.risk.length + data.ideas.length > 0;
  const parts = [
    ...headings(guide),
    { id: 'route', text: 'The route to 6 Prizes' },
    ...(linked ? [{ id: 'connect', text: 'How the cards connect' }] : []),
    ...(linked ? [{ id: 'helps', text: 'What helps you' }] : []),
    ...(linked ? [{ id: 'watch', text: 'What to watch for' }] : []),
    ...(data.ideas.length ? [{ id: 'add', text: 'Cards you could add' }] : []),
    ...(guide ? [{ id: 'marks', text: 'How sure is a statement?' }] : []),
  ];
  return (
    <Book deck={deck.id} current={m.id} headings={parts}>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <Sprite id={deck.id} scale={2} />
        <span className="font-display text-3xl leading-none text-quiet">vs</span>
        <Sprite id={m.id} scale={2} />
      </div>
      <h1 className="page-title">
        How to beat {m.name} with {deck.name}
      </h1>
      {guide?.goal && <p className="lead">{guide.goal}</p>}
      <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className={`rate-chip ${v.side}`}>{pct(m.win)}</span>
        <span>
          {deck.name} wins {pct(m.win)} (±{Math.round(100 * margin(m.win, m.n))}) of {m.n} matches
          against {m.name}.
          <br />
          <strong>{rated.name}:</strong> {rated.why}
        </span>
      </p>
      {guide && (
        <>
          {guide.draft && <Draft />}
          <Markdown deck={deck.id} blocks={guide.blocks} />
        </>
      )}
      <PrizeRoute me={deck.name} foe={m.name} data={data} />
      {linked ? (
        <CardNetwork me={deck.name} foe={m.name} data={data} />
      ) : (
        <p className="note mt-16">
          The usual cards of these decks have no special answer to each other. This matchup comes
          down to how it is played.
        </p>
      )}
      <p className="note mt-12">
        {guide && 'This part is not from the written guide, so the two can disagree. '}
        The route and the links are worked out from what the cards say, using the cards that at
        least half of each deck&apos;s lists play. Damage is what is printed, without Tools,
        Supporters or damage to the Bench. The win rate comes from tournaments and doesn&apos;t
        prove that one card is the reason.
      </p>
      {guide && <MarkLegend deck={deck.id} />}
      <p className="mt-14">
        <Link href={vsUrl(m.id, deck.id)}>
          The other side: how to beat {deck.name} with {m.name}
        </Link>
      </p>
    </Book>
  );
}
