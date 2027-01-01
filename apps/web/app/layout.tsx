import '../styles/globals.css';
import type { Metadata } from 'next';
import { Jersey_10 } from 'next/font/google';
import localFont from 'next/font/local';
import Link from 'next/link';
import { MainNav } from '@/components/MainNav';
import { getSite } from '@/lib/data';
import { longDate } from '@/lib/format';

const geist = localFont({ src: '../fonts/Geist-Variable.woff2', variable: '--font-geist' });
const jersey = Jersey_10({
  weight: '400',
  subsets: ['latin', 'latin-ext'],
  variable: '--font-jersey',
});

export const metadata: Metadata = {
  title: { default: 'Katze Metabreaker', template: '%s | Katze Metabreaker' },
  description: 'Pokémon TCG meta decks, guides to play them, and a plan for every matchup.',
};

/** The matchup court in miniature. Same drawing as app/icon.svg. */
const Mark = () => (
  <svg viewBox="0 0 16 16" className="h-7 w-7" shapeRendering="crispEdges" aria-hidden="true">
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
    <html lang="en" className={`${geist.variable} ${jersey.variable}`}>
      <body>
        <header className="bar">
          <div className="wrap">
            <Link href="/" className="site-name">
              <Mark />
              Katze Metabreaker
            </Link>
            <MainNav />
          </div>
        </header>
        <main className="wrap pb-20 pt-8 sm:pt-12">{children}</main>
        <footer className="border-t border-line py-10 text-sm text-quiet">
          <div className="wrap">
            <p>
              {site.matches.toLocaleString('en-US')} matches from {site.events} online tournaments,{' '}
              {longDate(site.first)} to {longDate(site.last)}. Data from{' '}
              <a href="https://play.limitlesstcg.com">Limitless</a>, which also provides the deck
              icons and card pictures.
            </p>
            <p className="mt-1">
              Fan project. Not affiliated with Nintendo, The Pokémon Company or Limitless.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
