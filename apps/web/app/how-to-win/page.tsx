import type { Metadata } from 'next';
import { MatchupPicker } from '@/components/MatchupPicker';
import { getSite } from '@/lib/data';

export const metadata: Metadata = { title: 'How to win' };

export default function PickMatchupPage() {
  return (
    <>
      <div className="intro">
        <h1>How to win</h1>
        <p className="lead">
          Pick the deck you want to beat. Each matchup shows which cards help you, which ones hurt,
          and what you could add.
        </p>
      </div>
      <MatchupPicker decks={getSite().decks} />
    </>
  );
}
