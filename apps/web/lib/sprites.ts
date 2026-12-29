import data from '@/data/sprites.json';

export type SpriteFile = { name: string; w: number; h: number };

const files: Record<string, SpriteFile[] | undefined> = data;

/** The one or two Pokémon that stand for a deck. Empty when Limitless has none. */
export const spritesOf = (id: string): SpriteFile[] => files[id] ?? [];

/** The second Pokémon stands in front of the first and covers part of it. */
const OVERLAP = 0.35;

/** Where each sprite goes and how much room a deck needs, in sprite pixels. */
export function arrange(id: string) {
  let x = 0;
  const parts = spritesOf(id).map((s, i, all) => {
    const left = x;
    x += i < all.length - 1 ? Math.round(s.w * (1 - OVERLAP)) : s.w;
    return { ...s, left };
  });
  return {
    parts,
    w: Math.max(...parts.map((p) => p.left + p.w), 24),
    h: Math.max(...parts.map((p) => p.h), 24),
  };
}
