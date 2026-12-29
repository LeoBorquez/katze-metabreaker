import { arrange } from './sprites';
import type { Matchup } from './types';

/** The narrowest court. Wider screens only move decks further apart, so nothing can start to overlap. */
export const WIDTH = 1120;
const CENTER = WIDTH / 2;
const PER_POINT = 2000;

/** Win rate to horizontal position. Everything past 25% or 75% sits on the edge. */
export const xOf = (win: number) =>
  CENTER + (Math.max(0.25, Math.min(0.75, win)) - 0.5) * PER_POINT;

/** A horizontal position as a share of the court's width. */
export const percent = (x: number) => `${((100 * x) / WIDTH).toFixed(3)}%`;

/** Room under a deck's feet for its platform, name and win rate. */
export const LABEL = 44;
export const CENTER_SCALE = 3;

/** Whole and half steps only, so the pixels stay sharp. */
export const scaleOf = (share: number) => (share >= 0.05 ? 2 : share >= 0.018 ? 1.5 : 1);

/** `y` is where the deck stands. The sprite reaches `up` above it and the label `LABEL` below it. */
export type Node = Matchup & { x: number; y: number; w: number; up: number; scale: number };

/**
 * Place opponents left or right by win rate, then move each one up or down until it touches nothing.
 * The most popular decks are placed first, so they end up closest to the middle.
 */
export function layout(
  id: string,
  matchups: Matchup[],
): { nodes: Node[]; top: number; bottom: number } {
  const middle = arrange(id);
  const placed = [
    { x: CENTER, y: 0, w: Math.max(middle.w * CENTER_SCALE, 170), up: middle.h * CENTER_SCALE },
  ];
  const nodes = [...matchups]
    .sort((a, b) => b.share - a.share)
    .map((m) => {
      const scale = scaleOf(m.share);
      const size = arrange(m.id);
      const up = size.h * scale;
      const w = Math.max(m.name.length * 7, size.w * scale, 48) + 6;
      const x = Math.max(w / 2, Math.min(WIDTH - w / 2, xOf(m.win)));
      let y = 0;
      for (let k = 0; k < 1600; k++) {
        y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3;
        const free = placed.every(
          (p) =>
            Math.abs(p.x - x) >= (p.w + w) / 2 ||
            (y < p.y ? y + LABEL < p.y - p.up : p.y + LABEL < y - up),
        );
        if (free) break;
      }
      const node = { ...m, x, y, w, up, scale };
      placed.push(node);
      return node;
    });
  return {
    nodes,
    top: Math.min(...placed.map((p) => p.y - p.up)),
    bottom: Math.max(...placed.map((p) => p.y)) + LABEL,
  };
}
