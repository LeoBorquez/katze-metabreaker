import type { Metadata } from 'next';
import Link from 'next/link';
import { Book } from '@/components/Book';
import { Differences } from '@/components/ListComparison';
import { ListTabs } from '@/components/ListTabs';
import { Sprite } from '@/components/Sprite';
import { getDeck, getSite } from '@/lib/data';
import { pct } from '@/lib/format';

type Props = { params: { id: string } };

export const generateStaticParams = () => getSite().decks.map(({ id }) => ({ id }));
export const generateMetadata = ({ params }: Props): Metadata => ({
  title: `Best ${getDeck(params.id).name} lists`,
});

export default function BestListsPage({ params }: Props) {
  const { id, name, win, lists } = getDeck(params.id);
  const several = lists.length > 1;
  const headings = [
    { id: 'lists', text: 'The lists' },
    ...(several ? [{ id: 'differences', text: 'What makes each different' }] : []),
  ];
  return (
    <Book deck={id} current="lists" headings={headings}>
      <Sprite id={id} scale={2} />
      <h1 className="page-title">Best {name} lists</h1>
      <p className="lead">
        {lists.length
          ? `The exact 60 cards that did best in online tournaments. The whole deck wins ${pct(win)}.`
          : 'No exact list has enough matches yet to stand out.'}
      </p>
      {lists.length > 0 && (
        <section id="lists">
          <ListTabs lists={lists} />
          <p className="note mt-8">
            More matches count for more, and near copies are left out. Good players are part of a
            list&apos;s record, so expect less than it shows.
          </p>
        </section>
      )}
      {several && (
        <section id="differences">
          <h2>What makes each different</h2>
          <Differences lists={lists.map((l, i) => ({ label: `List ${i + 1}`, cards: l.cards }))} />
        </section>
      )}
      <p className="mt-14">
        <Link href={`/decks/${id}/`}>All numbers about {name}</Link>
      </p>
    </Book>
  );
}
