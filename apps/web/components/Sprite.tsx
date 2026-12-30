import Link from 'next/link';
import { arrange } from '@/lib/sprites';
import { vars } from '@/lib/format';

const BASE = process.env.BASE_PATH ?? '';

/** Sets the size of the sprites inside. The steps are in globals.css, one size up on a 4K screen. */
export const SCALE = { 1: 'x1', 1.5: 'x1-half', 2: 'x2', 3: 'x3' } as const;
export type Scale = keyof typeof SCALE;

/** Decoration only: the deck's name is always written next to it or on the control around it. */
export function Sprite({ id, scale = 1 }: { id: string; scale?: Scale }) {
  const { parts, w, h } = arrange(id);
  return (
    <span className={`sprite ${SCALE[scale]}`} style={vars({ w, h })} aria-hidden="true">
      {parts.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element -- pixel art must not be resampled
        <img
          key={p.name}
          src={`${BASE}/sprites/${p.name}.png`}
          alt=""
          style={vars({ w: p.w, h: p.h, left: p.left })}
        />
      ))}
    </span>
  );
}

type LinkProps = { id: string; name: string; compact?: boolean };

/** Columns of links line up by default. Use compact inside a run of several decks. */
export function DeckLink({ id, name, compact }: LinkProps) {
  return (
    <Link href={`/decks/${id}/`} className={compact ? 'deck-link compact' : 'deck-link'}>
      <span className="slot">
        <Sprite id={id} />
      </span>
      <span>{name}</span>
    </Link>
  );
}
