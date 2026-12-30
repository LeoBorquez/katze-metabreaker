import { Fragment } from 'react';
import { differences } from '@/lib/compare';
import { cardUrl } from '@/lib/format';
import type { ListCard } from '@/lib/types';

type Props = { lists: { label: string; cards: ListCard[] }[] };

/** Only the cards that differ. The first list is the one the others are compared with. */
export function ListComparison({ lists }: Props) {
  const { groups, same } = differences(lists.map((l) => l.cards));
  return (
    <div id="compare" className="mt-10">
      <h3 className="!font-display !text-3xl !font-normal leading-none">Where the lists differ</h3>
      <p className="note">
        {same} of the 60 cards are the same in all of them. These are not. A filled number is
        different from {lists[0]!.label.toLowerCase()}.
      </p>
      <table className="data compare max-w-3xl">
        <thead>
          <tr>
            <th scope="col">Card</th>
            {lists.map((l) => (
              <th key={l.label} scope="col" className="count">
                {l.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.label}>
              <tr>
                <th scope="rowgroup" colSpan={lists.length + 1}>
                  {g.label}
                </th>
              </tr>
              {g.cards.map((c) => (
                <tr key={c.name}>
                  <td>
                    <a href={cardUrl(c.ref)}>{c.name}</a>
                  </td>
                  {c.copies.map((n, i) => (
                    <td key={i} className="count">
                      <span className={n !== c.copies[0] ? 'changed' : n ? '' : 'text-quiet'}>
                        {n}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
