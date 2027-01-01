import { cardUrl } from '@/lib/format';
import type { HowToWin } from '@/lib/types';

const PRIZES = [1, 2, 3, 4, 5, 6];

/** A plan for the whole game: what to set up, then which Pokémon to knock out until 6 Prize cards are taken. */
export function PrizeRoute({ me, foe, data }: { me: string; foe: string; data: HowToWin }) {
  const { route, refs } = data;
  if (!route) {
    return (
      <section id="route">
        <h2>The route to 6 Prizes</h2>
        <p className="note">
          The usual {me} attackers have no clear way to take 6 Prize cards from {foe} going by the
          damage on their cards alone.
        </p>
      </section>
    );
  }
  let taken = 0;
  return (
    <section id="route">
      <h2>The route to 6 Prizes</h2>
      <p className="note">
        The fewest attacks that win the game: {route.attacks}. It is a plan to aim for, not a
        prediction.
      </p>
      <ol className="route">
        <li>
          <h3>Set up</h3>
          {route.setup.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </li>
        {route.steps.map((s) => {
          const before = taken;
          taken = Math.min(6, taken + s.prizes);
          return (
            <li key={s.target}>
              <h3>
                Knock out {s.count > 1 && `${s.count} `}
                <a href={cardUrl(refs[s.target] ?? '')}>{s.target}</a>
              </h3>
              <p className="prizes">
                <span aria-hidden="true">
                  {PRIZES.map((p) => (
                    <i key={p} className={p <= before ? 'had' : p <= taken ? 'now' : ''} />
                  ))}
                </span>
                {taken} of 6 Prizes
              </p>
              <p>{s.text}</p>
            </li>
          );
        })}
      </ol>
      <ul className="mt-6 max-w-prose list-disc space-y-1 pl-5">
        {route.extra && (
          <li>If a target never comes into play, knock out more {route.extra} instead.</li>
        )}
        {route.fewer.map((c) => (
          <li key={c}>{c} can cost you 1 Prize card, so be ready for one more knockout.</li>
        ))}
      </ul>
    </section>
  );
}
