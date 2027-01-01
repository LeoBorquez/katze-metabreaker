import type { Metadata } from 'next';
import Link from 'next/link';
import { Book } from '@/components/Book';
import { MatchupRows } from '@/components/MatchupMap';
import { Sprite } from '@/components/Sprite';
import { getDeck, getSite } from '@/lib/data';
import { joinNames, pct, verdict } from '@/lib/format';
import type { Matchup } from '@/lib/types';

type Props = { params: { id: string } };

export const generateStaticParams = () => getSite().decks.map(({ id }) => ({ id }));
export const generateMetadata = ({ params }: Props): Metadata => ({
  title: `${getDeck(params.id).name} matchups`,
});

export default function DeckMatchupsPage({ params }: Props) {
  const { id, name, win, n, vs } = getDeck(params.id);
  /** The most popular decks that it clearly beats or loses to. */
  const names = (side: 'good' | 'bad') => {
    const clear = (m: Matchup) => {
      const v = verdict(m.win, m.n);
      return v.side === side && v.sure;
    };
    const top = vs
      .filter(clear)
      .sort((a, b) => b.share - a.share)
      .slice(0, 4);
    return joinNames(top.map((m) => m.name));
  };
  const good = names('good');
  const bad = names('bad');
  return (
    <Book deck={id} current="matchups" headings={[]}>
      <Sprite id={id} scale={2} />
      <h1 className="page-title">{name} matchups</h1>
      <p className="lead">
        It wins {pct(win, 1)} of {n.toLocaleString('en-US')} matches.
        {good && ` It is clearly ahead of ${good}.`}
        {bad && ` It struggles with ${bad}.`}
      </p>
      <section>
        <MatchupRows id={id} vs={vs} />
        <p className="note">
          Opponents with 10 or more matches, hardest first. Open a win rate for the plan. A hollow
          dot means the result could still be luck.
        </p>
      </section>
      <p className="mt-10">
        <Link href={`/decks/${id}/`}>See them on the matchup map</Link>
      </p>
    </Book>
  );
}
