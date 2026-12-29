import '../styles/globals.css';
import type { Metadata } from 'next';
import { Cabin } from 'next/font/google';
import Link from 'next/link';
import { getSite } from '@/lib/data';
import { longDate } from '@/lib/format';

const cabin = Cabin({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-cabin' });

export const metadata: Metadata = {
  title: { default: 'Katze Metabreaker', template: '%s | Katze Metabreaker' },
  description: 'Pokémon TCG meta decks, their matchups, and which cards improve them.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const site = getSite();
  return (
    <html lang="en" className={cabin.variable}>
      <body>
        <header className="wrap flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 pt-6">
          <Link href="/" className="site-name">
            Katze Metabreaker
          </Link>
          <nav className="flex flex-wrap gap-x-6 gap-y-1">
            <Link href="/">Decks</Link>
            <Link href="/matchups/">Matchups</Link>
            <Link href="/cards/">Cards</Link>
            <Link href="/about/">How it works</Link>
          </nav>
        </header>
        <main className="wrap pb-20 pt-10">{children}</main>
        <footer className="wrap border-t border-line py-8 text-sm text-quiet">
          <p>
            {site.matches.toLocaleString('en-US')} matches from {site.events} online tournaments,{' '}
            {longDate(site.first)} to {longDate(site.last)}. Data from{' '}
            <a href="https://play.limitlesstcg.com">Limitless</a>.
          </p>
          <p className="mt-1">
            Fan project. Not affiliated with Nintendo, The Pokémon Company or Limitless.
          </p>
        </footer>
      </body>
    </html>
  );
}
