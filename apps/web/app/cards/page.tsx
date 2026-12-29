import type { Metadata } from 'next';
import { CardSearch } from '@/components/CardSearch';
import { getCards } from '@/lib/data';

export const metadata: Metadata = { title: 'Cards' };

export default function CardsPage() {
  return (
    <>
      <div className="intro">
        <h1>Cards and the decks that play them</h1>
        <p className="lead">
          Look for an attacker of the type your bad matchup is weak to, then see which decks already
          use it.
        </p>
      </div>
      <CardSearch cards={getCards()} />
    </>
  );
}
