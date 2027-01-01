# Katze Metabreaker

A website that tracks Pokémon TCG meta decks: how popular they are, who beats whom, and which cards improve them.
It updates itself once a day and is hosted on GitHub Pages.

Built from a Next.js monorepo template. Its API, mobile app and AWS infrastructure were left out because GitHub Pages
only serves static files.

Live at https://leoborquez.github.io/katze-metabreaker/

## How it fits together

```
Limitless API ──► graph/events/*.json.gz ──► graph/meta.db ──► apps/web/data/*.json ──► website
                  one file per tournament    SQLite graph      built, not in git
                  (kept in git)              (not in git)
```

- `graph/meta.py`: downloads tournaments, builds the graph, answers questions. Standard library Python.
- `graph/icons.json`: which Pokémon stand for each deck, as Limitless draws them. `meta.py sprites` copies those images into
  the website when it is built. They are not kept in git.
- `graph/pictures/`: a small picture of each card in the lists on the site, from Limitless. `meta.py pictures` downloads
  the ones that are missing and copies them into the website.
- `graph/japan/`: top 16 lists of Japanese City Leagues, one file per event. They have no match results, so they only feed
  the Japan page and the Japanese lists on deck pages, never a win rate.
- `graph/config.json`: time window, smallest tournament, `format_start`, and the City League dates in `japan`.
- `content/lists/`: decklists kept by hand. Name the file after the deck's id and it shows up on that deck's page.
- `guides/`: the text of the playbook pages, one folder for each deck and one file for each matchup. Edit the Markdown and
  the site follows. Win rates and ratings are not in the files, the site works them out from the newest data. Change `Status: first draft` when a player has checked a guide.
- `apps/web/`: Next.js static site.

## Run it locally

Needs Python 3.11+, Node 22+ and pnpm.

```sh
pnpm install
make data
make dev
```

| Task                            | Command                                       |
| ------------------------------- | --------------------------------------------- |
| Get new tournaments and rebuild | `make refresh`                                |
| Rebuild from saved tournaments  | `make data`                                   |
| Get City League lists           | `make japan`                                  |
| All checks                      | `make test`                                   |
| Deck advice in the terminal     | `python3 graph/meta.py improve "N's Zoroark"` |

`make refresh` waits 6 seconds between downloads because Limitless allows 50 requests per 5 minutes.

## When a new set becomes legal

Set `format_start` in `graph/config.json` to the first legal day, for example `"2027-01-30"`. Older results then stop
counting toward win rates. They stay in the week by week history.

Japan gets new cards first. Set `japan` in `graph/config.json` to dates when Japan had the same cards as the English
format, then run `make japan`. Only City Leagues between those dates are shown.

## The graph

`graph/meta.db` is plain SQLite.

| Link                   | Table     | Meaning                                                                                  |
| ---------------------- | --------- | ---------------------------------------------------------------------------------------- |
| deck → deck            | `matchup` | win rate and number of matches                                                           |
| deck → card            | `uses`    | share of lists with the card, average copies                                             |
| card → card            | (export)  | what a deck's usual cards do to another deck's, read from the card texts by `how_to_win` |
| deck + card → opponent | `tech`    | win rate with the card minus without it (filled during `export` and `improve`)           |

```sh
sqlite3 -box graph/meta.db "SELECT opp_deck, n, round(100*win,1) win FROM matchup WHERE deck='n-zoroark' AND n>=20 ORDER BY win"
```

Player names are not stored, only a short hash that tells two players apart.

## Publishing

`.github/workflows/pages.yml` publishes on every push to `main` and once a day. In the repo's settings, Pages must use
"GitHub Actions" as its source.
