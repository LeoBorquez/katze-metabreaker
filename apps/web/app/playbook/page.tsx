import type { Metadata } from 'next';
import Link from 'next/link';
import { DeckFinder } from '@/components/DeckFinder';
import { getSite } from '@/lib/data';
import { deckGuide, writtenFor } from '@/lib/guides';

export const metadata: Metadata = {
  title: 'Playbook',
  description: 'Guides for Pokémon TCG decks: the best lists, how to play them, and every matchup.',
};

export default function PlaybookPage() {
  const decks = getSite().decks.map(({ id, name, win, share, vs }) => {
    const written = writtenFor(id);
    const guides = deckGuide(id) ? vs.filter((m) => written.has(m.id)).length : 0;
    return { id, name, win, share, guides };
  });
  return (
    <>
      <div className="hero">
        <h1>Playbook</h1>
        <p className="lead">
          Pick your deck. See its best lists, learn how to play it, and go into each matchup with a
          plan.
        </p>
      </div>
      <DeckFinder decks={decks} />
      <p className="note mx-auto mt-10 text-center">
        Know who you want to beat, but not with what?{' '}
        <Link href="/how-to-win/">Start from the opponent</Link>
      </p>
    </>
  );
}
