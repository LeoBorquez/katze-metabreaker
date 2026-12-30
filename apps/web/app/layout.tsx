import '../styles/globals.css';
import type { Metadata } from 'next';
import { Cabin, Jersey_10 } from 'next/font/google';
import Link from 'next/link';
import { getSite } from '@/lib/data';
import { longDate } from '@/lib/format';

const cabin = Cabin({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-cabin' });
const jersey = Jersey_10({
  weight: '400',
  subsets: ['latin', 'latin-ext'],
  variable: '--font-jersey',
});

export const metadata: Metadata = {
  title: { default: 'Katze Metabreaker', template: '%s | Katze Metabreaker' },
  description: 'Pokémon TCG meta decks, their matchups, and which cards improve them.',
};

/** The matchup court in miniature. Same drawing as app/icon.svg. */
const Mark = () => (
  <svg viewBox="0 0 16 16" className="h-8 w-8" shapeRendering="crispEdges" aria-hidden="true">
    <path fill="var(--frame)" d="M1 0h14v1h1v14h-1v1H1v-1H0V1h1z" />
    <path fill="var(--bad)" d="M2 2h6v12H2z" />
    <path fill="var(--good)" d="M8 2h6v12H8z" />
    <path fill="#fff" d="M7 2h2v3h1v1h1v4h-1v1H9v3H7v-3H6v-1H5V6h1V5h1z" />
    <path fill="#1b1530" d="M7 6h2v1h1v2H9v1H7V9H6V7h1z" />
  </svg>
);

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const site = getSite();
  return (
    <html lang="en" className={`${cabin.variable} ${jersey.variable}`}>
      <body>
        <header className="wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-2 pt-5">
          <Link href="/" className="site-name">
            <Mark />
            Katze Metabreaker
          </Link>
          <nav className="flex flex-wrap gap-x-6 gap-y-1">
            <Link href="/">Decks</Link>
            <Link href="/matchups/">Matchups</Link>
            <Link href="/how-to-win/">How to win</Link>
            <Link href="/japan/">Japan</Link>
            <Link href="/cards/">Cards</Link>
            <Link href="/about/">How it works</Link>
          </nav>
        </header>
        <main className="wrap pb-20 pt-8 sm:pt-12">{children}</main>
        <footer className="wrap border-t border-line py-8 text-sm text-quiet">
          <p>
            {site.matches.toLocaleString('en-US')} matches from {site.events} online tournaments,{' '}
            {longDate(site.first)} to {longDate(site.last)}. Data from{' '}
            <a href="https://play.limitlesstcg.com">Limitless</a>, which also provides the deck
            icons and card pictures.
          </p>
          <p className="mt-1">
            Fan project. Not affiliated with Nintendo, The Pokémon Company or Limitless.
          </p>
        </footer>
      </body>
    </html>
  );
}
