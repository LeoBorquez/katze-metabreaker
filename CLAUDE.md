# katze-metabreaker

Static website that tracks Pokémon TCG meta decks, plus the Python knowledge graph behind it. See `README.md` for the data flow.

## Key commands

| Task                     | Command        |
| ------------------------ | -------------- |
| Rebuild data             | `make data`    |
| Download new tournaments | `make refresh` |
| Dev server               | `make dev`     |
| All checks               | `make test`    |
| Build                    | `pnpm build`   |

## Conventions

- **pnpm only**, no `npm` or `yarn`.
- `graph/meta.py` uses the standard library only.
- `graph/events/`, `graph/japan/`, `graph/cards.json`, `graph/icons.json` and `graph/pictures/` are the permanent record. Never edit or delete them by hand.
- `graph/meta.db`, `apps/web/data/`, `apps/web/public/sprites/` and `apps/web/public/pictures/` are generated. Change `graph/meta.py` instead.
- Stay under the Limitless limit of 50 API requests per 5 minutes.
- Look: near-black with hairlines like orca.dev, dark only. Blue means winning, red means losing, violet means even. Yellow is only in the logo. Tokens are in `apps/web/styles/globals.css`.
- Fonts: Geist for text and headings, Jersey 10 for the site name, win rates and the matchup map.
- Deck sprites are pixel art. Show them with `components/Sprite.tsx`, at 1, 1.5, 2 or 3 times their size (up to 4 on 4K screens), never smoothed.
- `guides/<deck id>/` is the text of the playbook pages. `README.md` is how to play the deck, each other file is one matchup. Don't write win rates or ratings in them: the site works those out every day. `lib/markdown.ts` reads headings, lists, tables, bold text and links, nothing else.
- Japanese City League data has no match results. Never mix it into win rates.
- Card effects are correlations. Site text must not claim that a card causes wins.
- **No git commits**: the user reviews and commits. The daily workflow is the one exception and only commits `graph/`.
