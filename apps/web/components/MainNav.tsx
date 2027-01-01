'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Each page with the start of the addresses that belong to it. */
const PAGES: { to: string; label: string; also?: RegExp }[] = [
  { to: '/', label: 'Decks', also: /^\/decks\/[^/]+\/?$/ },
  { to: '/playbook/', label: 'Playbook', also: /^\/(playbook|how-to-win|decks\/[^/]+\/vs)\// },
  { to: '/matchups/', label: 'Matchups' },
  { to: '/japan/', label: 'Japan' },
  { to: '/cards/', label: 'Cards' },
  { to: '/about/', label: 'How it works' },
];

export function MainNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main">
      {PAGES.map(({ to, label, also }) => (
        <Link
          key={to}
          href={to}
          aria-current={path === to ? 'page' : also?.test(path) ? 'true' : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
