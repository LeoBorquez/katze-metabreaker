'use client';

import { useEffect, useState } from 'react';
import type { Heading } from '@/lib/guides';

/** How far below the top of the window a heading counts as reached. Clears the site's header. */
const LINE = 120;

export function OnThisPage({ headings }: { headings: Heading[] }) {
  const [active, setActive] = useState(headings[0]?.id);
  useEffect(() => {
    const follow = () => {
      const passed = headings.filter(({ id }) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && top < LINE;
      });
      const atEnd =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      setActive((atEnd ? headings : passed).at(-1)?.id ?? headings[0]?.id);
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    return () => window.removeEventListener('scroll', follow);
  }, [headings]);
  if (headings.length < 2) return <div />;
  return (
    <nav className="on-this-page" aria-label="On this page">
      <p>On this page</p>
      <ul>
        {headings.map((h) => (
          <li key={h.id}>
            <a href={`#${h.id}`} aria-current={h.id === active ? 'true' : undefined}>
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
