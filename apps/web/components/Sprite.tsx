import Link from 'next/link';
import { arrange } from '@/lib/sprites';

const BASE = process.env.BASE_PATH ?? '';

/** Decoration only: the deck's name is always written next to it or on the control around it. */
export function Sprite({ id, scale = 1 }: { id: string; scale?: number }) {
  const { parts, w, h } = arrange(id);
  return (
    <span className="sprite" style={{ width: w * scale, height: h * scale }} aria-hidden="true">
      {parts.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element -- pixel art must not be resampled
        <img
          key={p.name}
          src={`${BASE}/sprites/${p.name}.png`}
          alt=""
          style={{ width: p.w * scale, height: p.h * scale, left: p.left * scale }}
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
