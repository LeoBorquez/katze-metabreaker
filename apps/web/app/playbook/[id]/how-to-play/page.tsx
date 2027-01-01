import type { Metadata } from 'next';
import { Book } from '@/components/Book';
import { Draft } from '@/components/Draft';
import { Markdown, MarkLegend } from '@/components/Markdown';
import { GuideMatchups } from '@/components/GuideMatchups';
import { Sprite } from '@/components/Sprite';
import { getDeck, getSite } from '@/lib/data';
import { deckGuide, guideDecks, headings } from '@/lib/guides';

type Props = { params: { id: string } };

/** A deck with few recent matches has no page, so its guide waits until the deck returns. */
export const generateStaticParams = () => {
  const ids = new Set(getSite().decks.map((d) => d.id));
  return guideDecks()
    .filter((id) => ids.has(id))
    .map((id) => ({ id }));
};
export const generateMetadata = ({ params }: Props): Metadata => ({
  title: `How to play ${getDeck(params.id).name}`,
  description: deckGuide(params.id)!.intro,
});

export default function HowToPlayPage({ params }: Props) {
  const { id, name } = getDeck(params.id);
  const guide = deckGuide(id)!;
  return (
    <Book
      deck={id}
      current="play"
      headings={[
        ...headings(guide),
        { id: 'matchups', text: 'Matchups' },
        { id: 'marks', text: 'How sure is a statement?' },
      ]}
    >
      <Sprite id={id} scale={2} />
      <h1 className="page-title">How to play {name}</h1>
      <p className="lead">{guide.intro}</p>
      {guide.draft && <Draft />}
      <Markdown deck={id} blocks={guide.blocks} />
      <GuideMatchups id={id} />
      <MarkLegend deck={id} />
    </Book>
  );
}
