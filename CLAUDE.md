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
- `graph/events/` and `graph/cards.json` are the permanent record. Never edit or delete them by hand.
- `graph/meta.db` and `apps/web/data/` are generated. Change `graph/meta.py` instead.
- Stay under the Limitless limit of 50 API requests per 5 minutes.
- Colors: blue means winning, red means losing, yellow only frames the matchup map. Tokens are in `apps/web/styles/globals.css`.
- Card effects are correlations. Site text must not claim that a card causes wins.
- **No git commits**: the user reviews and commits. The daily workflow is the one exception and only commits `graph/`.
