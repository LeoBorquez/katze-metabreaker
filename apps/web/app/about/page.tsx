import type { Metadata } from 'next';
import { getSite } from '@/lib/data';

export const metadata: Metadata = { title: 'How it works' };

export default function AboutPage() {
  const { minPlayers } = getSite();
  return (
    <div className="prose-page">
      <h1>How it works</h1>
      <div className="topics">
        <div>
          <p>
            Every deck and every card is a point in a graph, and tournament results are the lines
            between them. Decks connect to the decks they beat, to the cards they play, and to the
            cards that changed how they did against each opponent.
          </p>
        </div>
        <div>
          <h2>Where the numbers come from</h2>
          <p>
            Standard format tournaments on Limitless with {minPlayers} or more players, from the
            last four weeks. The site updates once a day. Ties count as half a win. These are online
            tournaments, so expect your local shop or a Regional to look different.
          </p>
        </div>
        <div>
          <h2>What the Japan page adds</h2>
          <p>
            City Leagues are official events in Japanese shops. Limitless lists the top 16 of each,
            with their cards but without match results, so they never change a win rate on this
            site. Their decks have no names, so each list gets the name of the online deck it shares
            most cards with. In a test on online lists that was right about 97% of the time.
          </p>
        </div>
        <div>
          <h2>When a matchup counts as good or bad</h2>
          <p>
            Below 45% is losing and above 55% is winning. A hollow ring means the result could still
            be luck: with that few matches, an even matchup would often look the same. The bar
            behind each dot is the 95% range the real win rate is likely in.
          </p>
        </div>
        <div>
          <h2>What a card&apos;s effect means</h2>
          <p>
            It is the win rate of lists with the card minus lists without it, after taking out how
            hard each opponent is. The ± is the 95% margin, and only cards clearly above or below
            zero are listed. Good players may pick a card first and win for other reasons, and with
            hundreds of cards compared, a few will look good by chance. Use it to choose what to
            test.
          </p>
        </div>
        <div>
          <h2>Where the how to win pages come from</h2>
          <p>
            A set of rules reads the card texts of both decks and looks for links: weaknesses,
            one-hit knockouts, Abilities that stop attacks, and cards that get around them. It
            can&apos;t see combinations, hand size or timing, so treat it as a starting point. The
            route is the smallest number of attacks that takes 6 Prize cards from the Pokémon most
            lists play. Decks with a shorter route don&apos;t win more often, so it is no forecast.
          </p>
        </div>
        <div>
          <h2>How the playbook guides are made</h2>
          <p>
            They are written for each deck and matchup from card texts, tournament results and, for
            N&apos;s Zoroark against Dragapult, thousands of games between two bots. A small mark
            after a sentence says which of these it is from. A guide stays a first draft until a
            player has checked it. Decks without a written guide still get their best lists and a
            route for each matchup.
          </p>
        </div>
        <div>
          <h2>Known gaps</h2>
          <p>
            Different cards with the same name are counted as one card. Decks are named by
            Limitless, so two builds of the same deck can share a name. Player names are not stored.
          </p>
        </div>
      </div>
    </div>
  );
}
