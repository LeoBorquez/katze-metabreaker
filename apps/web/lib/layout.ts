import type { Matchup } from './types';

export const WIDTH = 1100;
const CENTER = WIDTH / 2;

/** Win rate to horizontal position. Everything past 20% or 80% sits on the edge. */
export const xOf = (win: number) => CENTER + (Math.max(0.2, Math.min(0.8, win)) - 0.5) * 1600;

export type Node = Matchup & { x: number; y: number; r: number; w: number };

/**
 * Place opponents left or right by win rate, then move each one up or down until its circle and label
 * touch nothing. The most popular decks are placed first, so they end up closest to the middle line.
 */
export function layout(matchups: Matchup[]): { nodes: Node[]; top: number; bottom: number } {
  const label = 40;
  const biggest = Math.max(...matchups.map((m) => m.share), 0.0001);
  const placed = [{ x: CENTER, y: 0, w: 190, r: 28 }];
  const nodes = [...matchups]
    .sort((a, b) => b.share - a.share)
    .map((m) => {
      const r = 8 + 16 * Math.sqrt(m.share / biggest);
      const w = Math.max(m.name.length * 7.6, 44) + 10;
      const x = Math.max(w / 2, Math.min(WIDTH - w / 2, xOf(m.win)));
      let y = 0;
      for (let k = 0; k < 600; k++) {
        y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 6;
        const free = placed.every(
          (p) =>
            Math.abs(p.x - x) > (p.w + w) / 2 ||
            (y < p.y ? y + r + label < p.y - p.r : p.y + p.r + label < y - r),
        );
        if (free) break;
      }
      const node = { ...m, x, y, r, w };
      placed.push(node);
      return node;
    });
  return {
    nodes,
    top: Math.min(...placed.map((p) => p.y - p.r)) - 14,
    bottom: Math.max(...placed.map((p) => p.y + p.r + label)) + 8,
  };
}
