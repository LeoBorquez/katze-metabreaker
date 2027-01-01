import Link from 'next/link';
import { Fragment } from 'react';
import { getCards, getPictures } from '@/lib/data';
import { cardImage, cardUrl } from '@/lib/format';
import { deckGuide, guideLink } from '@/lib/guides';
import { inline, MARKS, type Block, type Table } from '@/lib/markdown';
import { DeckList } from './DeckList';

/** `deck` is whose guide the text is from. Its links start there. */
function Text({ deck, children }: { deck: string; children: string }) {
  return (
    <>
      {inline(children).map((part, i) => {
        // Bold text can have a link inside.
        if (part.kind === 'strong') {
          return (
            <strong key={i}>
              <Text deck={deck}>{part.text}</Text>
            </strong>
          );
        }
        if (part.kind === 'mark') {
          return (
            <span key={i} className="mark" title={MARKS[part.text]}>
              {part.text}
            </span>
          );
        }
        if (part.kind === 'link') {
          const to = guideLink(deck, part.to);
          if (!to) return <Fragment key={i}>{part.text}</Fragment>;
          const Tag = to.startsWith('/') ? Link : 'a';
          return (
            <Tag key={i} href={to}>
              {part.text}
            </Tag>
          );
        }
        return <Fragment key={i}>{part.text}</Fragment>;
      })}
    </>
  );
}

/** Small card pictures for the names in a cell, such as "Riolu, Makuhita". */
function Thumbs({ names }: { names: string }) {
  const refs = names.split(', ').flatMap((n) => getPictures().get(n) ?? []);
  if (!refs.length) return null;
  return (
    <span className="thumbs">
      {refs.map((ref) => (
        <a key={ref} href={cardUrl(ref)} tabIndex={-1} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- a static site has no image server */}
          <img src={cardImage(ref)} alt="" loading="lazy" />
        </a>
      ))}
    </span>
  );
}

function DataTable({ deck, table }: { deck: string; table: Table }) {
  const targets = table.head[0] === 'Target';
  return (
    <div className="scroll">
      <table className={targets ? 'data targets' : 'data'}>
        <thead>
          <tr>
            {table.head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c}>
                  {targets && c === 0 ? (
                    <span className="target">
                      <Thumbs names={cell} />
                      <span>{cell}</span>
                    </span>
                  ) : (
                    <Text deck={deck}>{cell}</Text>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The 60 cards as pictures. Stays a table when the site doesn't know one of the cards. */
function Cards({ deck, block }: { deck: string; block: Extract<Block, { kind: 'cards' }> }) {
  const known = new Map(getCards().map((c) => [c.name, c]));
  const cards = block.cards.flatMap(({ count, name }) => {
    const card = known.get(name);
    return card ? [{ count, name, ref: card.ref, kind: card.kind }] : [];
  });
  if (cards.length < block.cards.length) return <DataTable deck={deck} table={block.table} />;
  return <DeckList cards={cards} />;
}

export function Markdown({ deck, blocks }: { deck: string; blocks: Block[] }) {
  return (
    <div className="guide">
      {blocks.map((b, i) => {
        if (b.kind === 'heading') {
          const Tag = b.level === 2 ? 'h2' : 'h3';
          return (
            <Tag key={i} id={b.id}>
              {b.text}
            </Tag>
          );
        }
        if (b.kind === 'text') {
          return (
            <p key={i}>
              <Text deck={deck}>{b.text}</Text>
            </p>
          );
        }
        if (b.kind === 'list') {
          const items = b.items.map((t, k) => (
            <li key={k}>
              <Text deck={deck}>{t}</Text>
            </li>
          ));
          return b.ordered ? (
            <ol key={i} start={b.start}>
              {items}
            </ol>
          ) : (
            <ul key={i}>{items}</ul>
          );
        }
        if (b.kind === 'cards') return <Cards key={i} deck={deck} block={b} />;
        return <DataTable key={i} deck={deck} table={b} />;
      })}
    </div>
  );
}

/** Explains the marks after the sentences of a deck's guides. */
export function MarkLegend({ deck }: { deck: string }) {
  return (
    <section id="marks">
      <h2>How sure is a statement?</h2>
      <dl className="marks">
        {Object.entries(MARKS).map(([name, meaning]) => (
          <div key={name}>
            <dt>
              <span className="mark">{name}</span>
            </dt>
            <dd>
              {meaning} {name === 'Tournament' && deckGuide(deck)?.dated}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
