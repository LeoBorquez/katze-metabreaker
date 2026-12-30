'use client';

import { useEffect, useRef, type ReactNode } from 'react';

type Props = {
  title: string;
  /** Says what is inside while it is closed. */
  hint?: string;
  id?: string;
  open?: boolean;
  /** Start open where the page has a second column to fill. */
  openWide?: boolean;
  children: ReactNode;
};

/** A section that opens and closes with its title. A link to its id opens it. */
export function Fold({ title, hint, id, open, openWide, children }: Props) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (openWide && window.matchMedia('(min-width: 2400px)').matches) el.open = true;
    const follow = () => {
      if (!id || window.location.hash !== `#${id}`) return;
      el.open = true;
      el.scrollIntoView();
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [id, openWide]);
  return (
    <section id={id} className="fold">
      <details ref={ref} open={open}>
        <summary>
          <h2>{title}</h2>
          {hint && <span className="text-quiet">{hint}</span>}
        </summary>
        <div className="pb-12">{children}</div>
      </details>
    </section>
  );
}
