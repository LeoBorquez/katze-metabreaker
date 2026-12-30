"""Pokémon TCG meta knowledge graph.

Decks and cards are the nodes. Tournament results are the edges.

    python3 graph/meta.py fetch [--days 14] [--max-new 40]   save new tournaments to graph/events/
    python3 graph/meta.py build                              rebuild graph/meta.db from the saved files
    python3 graph/meta.py cards                              look up details for newly popular cards
    python3 graph/meta.py export                             write the website's data files
    python3 graph/meta.py sprites                            copy the deck sprites the website shows
    python3 graph/meta.py improve "N's Zoroark"              deck advice in the terminal

Standard library only. graph/events/, graph/cards.json and graph/icons.json are the permanent record and belong in git.
Everything else can be rebuilt from them.
"""
import argparse, gzip, hashlib, html, json, math, re, sqlite3, ssl, sys, time, urllib.error, urllib.request
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
EVENTS = HERE / "events"
CARDS = HERE / "cards.json"
ICONS = HERE / "icons.json"
DB = HERE / "meta.db"
SITE_DATA = HERE.parent / "apps" / "web" / "data"
SPRITES = HERE.parent / "apps" / "web" / "public" / "sprites"
CONFIG = json.loads((HERE / "config.json").read_text())

API = "https://play.limitlesstcg.com/api/tournaments"
SPRITE_URL = "https://r2.limitlesstcg.net/pokemon/gen9"
API_DELAY = 6.3  # Limitless allows 50 API requests per 5 minutes
MIN_PLAYERS = CONFIG["min_players"]

SCHEMA = """
CREATE TABLE tournament(id TEXT PRIMARY KEY, name TEXT, date TEXT, players INT);
CREATE TABLE deck(id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE card(name TEXT PRIMARY KEY, kind TEXT, ref TEXT, type TEXT, hp INT, weakness TEXT, text TEXT);
CREATE TABLE entry(id INTEGER PRIMARY KEY, tournament TEXT, player TEXT, deck TEXT, placing INT,
                   wins INT, losses INT, ties INT, has_list INT, day TEXT);
CREATE TABLE entry_card(entry INT, card TEXT, count INT, PRIMARY KEY(entry, card)) WITHOUT ROWID;
-- Every match is stored twice, once from each side. result: 1 win, 0 loss, 0.5 tie.
CREATE TABLE match(tournament TEXT, entry INT, deck TEXT, opp_deck TEXT, result REAL, day TEXT);
CREATE INDEX match_deck ON match(deck, opp_deck);
CREATE INDEX entry_deck ON entry(deck);
-- Edge deck -> deck
CREATE VIEW matchup AS SELECT deck, opp_deck, count(*) n, avg(result) win FROM match GROUP BY deck, opp_deck;
-- Edge deck -> card
CREATE VIEW uses AS
  SELECT e.deck, c.card, count(*) lists, avg(c.count) avg_count,
         1.0 * count(*) / (SELECT count(*) FROM entry x WHERE x.deck = e.deck AND x.has_list) share
  FROM entry e JOIN entry_card c ON c.entry = e.id GROUP BY e.deck, c.card;
-- Edge deck + card -> opponent ('*' = every deck)
CREATE TABLE tech(deck TEXT, card TEXT, opp TEXT, n INT, players INT, lift REAL, se REAL);
"""

TLS = ssl.create_default_context()
if not TLS.get_ca_certs() and Path("/etc/ssl/cert.pem").exists():
    TLS.load_verify_locations("/etc/ssl/cert.pem")  # python.org builds on macOS ship without root certificates


def get(url, binary=False):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30, context=TLS) as r:
                return r.read() if binary else r.read().decode()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            wait = int(e.headers.get("retry-after", 60)) + 1
            print(f"rate limited, waiting {wait}s", flush=True)
            time.sleep(wait)
    raise RuntimeError(f"still rate limited: {url}")


# ---------------------------------------------------------------- saved tournaments

def compact(tournament, standings, pairings):
    """Keep only what the graph needs. Player names are replaced by a short hash: the graph has to know
    that two results belong to the same player, not who that player is."""
    cards, index, entries, seat = [], {}, [], {}
    decks = {}
    for s in standings:
        deck = s.get("deck") or {}
        did = deck.get("id") or "other"
        decks[did] = deck.get("name") or "Other"
        flat = []
        for kind, items in (s.get("decklist") or {}).items():
            for x in items:
                key = (kind, x["name"], x["set"], x["number"])
                if key not in index:
                    index[key] = len(cards)
                    cards.append(list(key))
                flat += [index[key], x["count"]]
        r = s.get("record") or {}
        seat[s["player"]] = len(entries)
        entries.append([hashlib.sha256(s["player"].encode()).hexdigest()[:10], did, s.get("placing"),
                        r.get("wins", 0), r.get("losses", 0), r.get("ties", 0), flat])
    matches = []
    for m in pairings:
        a, b, w = m.get("player1"), m.get("player2"), m.get("winner")
        if a in seat and b in seat and w in (a, b, 0):  # skips byes, double losses and unfinished matches
            matches.append([seat[a], seat[b], 0.5 if w == 0 else int(w == a)])
    return dict(id=tournament["id"], name=tournament["name"], date=tournament["date"][:10],
                players=tournament["players"], decks=decks, cards=cards, entries=entries, matches=matches)


def save_event(event, folder=None):
    folder = folder or EVENTS
    folder.mkdir(parents=True, exist_ok=True)
    body = json.dumps(event, ensure_ascii=False, separators=(",", ":")).encode()
    # mtime=0 keeps the file identical when the same tournament is saved again
    (folder / f"{event['date']}_{event['id']}.json.gz").write_bytes(gzip.compress(body, 9, mtime=0))


def save_icons(standings):
    """Remember which Pokémon Limitless draws for each deck."""
    icons = json.loads(ICONS.read_text()) if ICONS.exists() else {}
    for s in standings:
        deck = s.get("deck") or {}
        if deck.get("id") and deck.get("icons"):
            icons[deck["id"]] = deck["icons"]
    ICONS.write_text(json.dumps(icons, ensure_ascii=False, indent=1, sort_keys=True) + "\n")


def load_event(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def fetch(days, max_new):
    now = datetime.now(timezone.utc)
    oldest = (now - timedelta(days=days)).isoformat()[:10]
    # Leave out the last day: those tournaments may still be running.
    newest = (now - timedelta(days=1)).isoformat()[:13]
    have = {p.name.split("_")[1].split(".")[0] for p in EVENTS.glob("*.json.gz")}
    found, page = {}, 1
    while True:
        batch = json.loads(get(f"{API}?game=PTCG&format=STANDARD&limit=250&page={page}"))
        found.update((t["id"], t) for t in batch)
        if not batch or min(t["date"] for t in batch) < oldest:
            break
        page += 1
        time.sleep(API_DELAY)
    todo = sorted((t for t in found.values() if t["players"] >= MIN_PLAYERS and t["id"] not in have
                   and oldest <= t["date"] < newest), key=lambda t: t["date"], reverse=True)
    print(f"{len(todo)} new tournaments, downloading {min(len(todo), max_new)}", flush=True)
    for t in todo[:max_new]:
        parts = []
        for kind in ("standings", "pairings"):
            time.sleep(API_DELAY)
            parts.append(json.loads(get(f"{API}/{t['id']}/{kind}")))
        save_event(compact(t, *parts))
        save_icons(parts[0])
        print(t["date"][:10], t["players"], t["name"], flush=True)


# ---------------------------------------------------------------- graph

def build():
    events = [load_event(p) for p in sorted(EVENTS.glob("*.json.gz"))]
    if not events:
        sys.exit("graph/events/ is empty. Run fetch first.")
    details = json.loads(CARDS.read_text()) if CARDS.exists() else {}
    DB.unlink(missing_ok=True)
    db = sqlite3.connect(DB)
    db.executescript(SCHEMA)
    refs, kinds = defaultdict(Counter), {}
    for ev in events:
        tid, day = ev["id"], ev["date"]
        db.execute("INSERT INTO tournament VALUES(?,?,?,?)", (tid, ev["name"], day, ev["players"]))
        for d in ev["decks"].items():
            db.execute("INSERT INTO deck VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name", d)
        ids = []
        for player, deck, placing, w, l, t, flat in ev["entries"]:
            cards = Counter()
            for i, n in zip(flat[::2], flat[1::2]):
                kind, name, set_, number = ev["cards"][i]
                cards[name] += n
                kinds[name] = kind
                refs[name][f"{set_}/{number}"] += 1
            eid = db.execute("INSERT INTO entry VALUES(NULL,?,?,?,?,?,?,?,?,?)",
                             (tid, player, deck, placing, w, l, t, bool(cards), day)).lastrowid
            db.executemany("INSERT INTO entry_card VALUES(?,?,?)", [(eid, c, n) for c, n in cards.items()])
            ids.append((eid, deck))
        for a, b, r in ev["matches"]:
            db.execute("INSERT INTO match VALUES(?,?,?,?,?,?)", (tid, ids[a][0], ids[a][1], ids[b][1], r, day))
            db.execute("INSERT INTO match VALUES(?,?,?,?,?,?)", (tid, ids[b][0], ids[b][1], ids[a][1], 1 - r, day))
    for name, kind in kinds.items():
        d = details.get(name, {})
        db.execute("INSERT INTO card VALUES(?,?,?,?,?,?,?)", (name, kind, refs[name].most_common(1)[0][0],
                                                               d.get("type"), d.get("hp"), d.get("weakness"), d.get("text")))
    db.commit()
    for t in ("tournament", "deck", "card", "entry", "match"):
        print(f"{t:11}{db.execute(f'SELECT count(*) FROM {t}').fetchone()[0]:>8}")
    return db


def keep_recent(db):
    """Limit the graph to the current format: a rolling window, never reaching back past format_start.
    Works on the open connection only; meta.db keeps the full history."""
    last = db.execute("SELECT max(date) FROM tournament").fetchone()[0]
    first = (date.fromisoformat(last) - timedelta(days=CONFIG["window_days"] - 1)).isoformat()
    first = max(first, CONFIG.get("format_start") or first)
    db.execute("DELETE FROM entry_card WHERE entry IN (SELECT id FROM entry WHERE day<?)", (first,))
    for table, col in (("match", "day"), ("entry", "day"), ("tournament", "date")):
        db.execute(f"DELETE FROM {table} WHERE {col}<?", (first,))
    # Temporary tables hide the views of the same name, so later queries don't recompute them.
    for view, key in (("uses", "deck, card"), ("matchup", "deck, opp_deck")):
        db.execute(f"CREATE TEMP TABLE {view} AS SELECT * FROM main.{view}")
        db.execute(f"CREATE INDEX temp.{view}_key ON {view}({key})")
    db.execute("CREATE INDEX temp.uses_card ON uses(card)")
    score_tech(db)
    return first, last


def score_tech(db, min_deck=300, min_n=40, min_players=5):
    """How much better than the deck's usual result do lists with a card do?

    Each match is compared with the deck's average against that same opponent, so a card isn't credited
    for easy pairings. Lift is lists with the card minus lists without it. The standard error groups
    matches by player, because one strong player's results aren't independent evidence.
    """
    decks = db.execute("SELECT deck FROM match WHERE deck<>'other' GROUP BY deck HAVING count(*)>=?", (min_deck,)).fetchall()
    for deck, in decks:
        rows = db.execute("SELECT m.entry, e.player, m.opp_deck, m.result FROM match m JOIN entry e ON e.id=m.entry "
                          "WHERE m.deck=? AND e.has_list", (deck,)).fetchall()
        if not rows:
            continue
        overall = sum(r[3] for r in rows) / len(rows)
        by_opp = defaultdict(list)
        for r in rows:
            by_opp[r[2]].append(r[3])
        base = {o: (sum(v) + 10 * overall) / (len(v) + 10) for o, v in by_opp.items()}
        lists = defaultdict(set)
        for entry, card in db.execute("SELECT c.entry, c.card FROM entry_card c JOIN entry e ON e.id=c.entry WHERE e.deck=?", (deck,)):
            lists[card].add(entry)
        for card, has in lists.items():
            for opp in ["*", *(o for o, v in by_opp.items() if len(v) >= 2 * min_n)]:
                groups = {True: defaultdict(list), False: defaultdict(list)}
                for entry, player, o, result in rows:
                    if opp in ("*", o):
                        groups[entry in has][player].append(result - base[o])
                stats = []
                for g in groups.values():
                    n = sum(map(len, g.values()))
                    if n < min_n or len(g) < min_players:
                        break
                    mean = sum(map(sum, g.values())) / n
                    var = sum(sum(x - mean for x in v) ** 2 for v in g.values()) / n ** 2
                    stats.append((n, len(g), mean, var))
                if len(stats) == 2:
                    (n, players, a, va), (_, _, b, vb) = stats
                    db.execute("INSERT INTO tech VALUES(?,?,?,?,?,?,?)", (deck, card, opp, n, players, a - b, math.sqrt(va + vb)))


def cards(min_share=0.15, min_lists=20):
    """Look up type, HP, weakness and text for cards that are played often enough to matter."""
    db = sqlite3.connect(DB)
    details = json.loads(CARDS.read_text()) if CARDS.exists() else {}
    todo = [r for r in db.execute("SELECT DISTINCT c.name, c.ref FROM card c JOIN uses u ON u.card=c.name "
                                  "WHERE u.share>=? AND u.lists>=?", (min_share, min_lists)) if r[0] not in details]
    for name, ref in todo:
        page = get(f"https://limitlesstcg.com/cards/{ref}")
        m = re.search(r'(?s)<div class="card-text">(.*?)<div class="card-(?:prints|legality|text-artist)', page)
        if not m:
            print("no card text found:", name, ref)
            continue
        text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", m[1])).split()).split(" Illustrated by")[0]
        head = re.search(r" - (\w+) - (\d+) HP ", text)
        weak = re.search(r"Weakness: (\w+)", text)
        details[name] = dict(type=head and head[1], hp=head and int(head[2]), weakness=weak and weak[1], text=text)
        write_json(CARDS, dict(sorted(details.items())), indent=1)
        time.sleep(0.4)
    db.executemany("UPDATE card SET type=:type, hp=:hp, weakness=:weakness, text=:text WHERE name=:name",
                   [dict(d, name=n) for n, d in details.items()])
    db.commit()
    print(f"{len(todo)} new cards looked up, {len(details)} known")


# ---------------------------------------------------------------- answers

def weakness_of(db, deck):
    """Weakness shared by the deck's Pokémon, weighted by copies played."""
    w = Counter()
    for weak, n in db.execute("SELECT c.weakness, u.avg_count*u.share FROM uses u JOIN card c ON c.name=u.card "
                              "WHERE u.deck=? AND c.weakness IS NOT NULL", (deck,)):
        w[weak] += n
    if not w:
        return None, 0
    weak, n = w.most_common(1)[0]
    return (None, 0) if weak == "none" else (weak, n / sum(w.values()))


def margin(win, n):
    """Half-width of the 95% interval around a win rate."""
    return 1.96 * math.sqrt(max(win * (1 - win), 0.01) / n)


def splashable(db, type_):
    """Basic Pokémon of a type that several different decks run as a one or two-of. The HP floor drops
    Basics that are only there to evolve."""
    return [dict(name=n, decks=d) for n, d in db.execute(
        "SELECT c.name, count(*) d FROM card c JOIN uses u ON u.card=c.name WHERE c.type=? AND c.text LIKE '%Pokémon - Basic%' "
        "AND c.hp>=100 AND u.avg_count<=2 AND u.share>=0.1 AND u.lists>=10 GROUP BY c.name HAVING d>=3 ORDER BY d DESC, c.name LIMIT 4", (type_,))]


def advice(db, deck, names, shares):
    """Bad matchups that cost the most, and what the graph says about fixing them."""
    out = []
    for opp, n, win in db.execute("SELECT opp_deck, n, win FROM matchup WHERE deck=? AND n>=20 AND opp_deck NOT IN ('other', ?)", (deck, deck)):
        if win + margin(win, n) >= 0.5:
            continue
        weak, part = weakness_of(db, opp)
        weak = weak if part >= 0.5 else None
        own = {c for c, in db.execute("SELECT card FROM uses WHERE deck=? AND share>=0.5", (deck,))}
        helped = [dict(card=c, n=k, players=p, lift=l, se=s) for c, k, p, l, s in db.execute(
            "SELECT card, n, players, lift, se FROM tech WHERE deck=? AND opp=? AND se>0 AND lift>=2*se ORDER BY lift/se DESC LIMIT 3", (deck, opp))]
        out.append(dict(id=opp, name=names[opp], n=n, win=win, cost=(0.5 - win) * shares.get(opp, 0), weak=weak,
                        attackers=[a for a in splashable(db, weak) if a["name"] not in own] if weak else [], helped=helped))
    return sorted(out, key=lambda x: -x["cost"])[:6]


def tech_groups(db, deck):
    """Split the card evidence: staples to keep, cards to try, cards to question. Only results of at
    least twice the standard error are listed; hundreds of cards are compared, so weaker ones are noise."""
    groups = dict(staples=[], tryout=[], doubt=[])
    for card, n, players, lift, se, share, avg in db.execute(
            "SELECT t.card, t.n, t.players, t.lift, t.se, u.share, u.avg_count FROM tech t JOIN uses u ON u.deck=t.deck AND u.card=t.card "
            "WHERE t.deck=? AND t.opp='*' AND t.se>0 AND abs(t.lift)>=2*t.se ORDER BY abs(t.lift/t.se) DESC", (deck,)):
        key = "doubt" if lift < 0 else "staples" if share >= 0.75 else "tryout"
        groups[key].append(dict(card=card, n=n, players=players, lift=lift, se=se, share=share, avg=avg))
    return {k: v[:8] for k, v in groups.items()}


def best_lists(db, deck, refs, limit=3, min_matches=5, prior=50, apart=4):
    """The lists that won most, over every tournament they were played in.

    A short winning streak is mostly luck, so each list starts from `prior` matches at the deck's usual
    win rate. Lists fewer than `apart` cards from a better one are skipped: they are the same list.
    A deck gets fewer than `limit` when no other list beats its usual win rate."""
    usual = db.execute("SELECT avg(result) FROM match WHERE deck=?", (deck,)).fetchone()[0]
    entries = defaultdict(dict)
    for e, card, n in db.execute("SELECT c.entry, c.card, c.count FROM entry_card c JOIN entry e ON e.id=c.entry WHERE e.deck=? ORDER BY c.entry, c.card", (deck,)):
        entries[e][card] = n
    results = defaultdict(Counter)
    for e, result, n in db.execute("SELECT entry, result, count(*) FROM match WHERE deck=? GROUP BY 1, 2", (deck,)):
        results[e][result] = n
    same = defaultdict(list)
    for e, cards_ in entries.items():
        same[tuple(cards_.items())].append(e)
    scored = []
    for key, ids in same.items():
        r = sum((results[e] for e in ids), Counter())
        n = r.total()
        won = r[1] + r[0.5] / 2
        if n >= min_matches and won > usual * n:
            scored.append(((won + prior * usual) / (n + prior), n, key, ids, r))
    scored.sort(key=lambda s: (-s[0], -s[1], s[2]))
    minus = lambda a, b: [[n - b.get(c, 0), c] for c, n in a.items() if n > b.get(c, 0)]
    out, kept = [], []
    for _, n, key, ids, r in scored:
        cards_ = dict(key)
        if any(sum(k for k, _ in minus(cards_, other)) < apart for other in kept):
            continue
        marks = ",".join("?" * len(ids))
        players, first, last = db.execute(f"SELECT count(DISTINCT player), min(day), max(day) FROM entry WHERE id IN ({marks})", ids).fetchone()
        best = db.execute(f"SELECT e.placing, t.players, t.name, t.id, t.date FROM entry e JOIN tournament t ON t.id=e.tournament "
                          f"WHERE e.id IN ({marks}) ORDER BY e.placing IS NULL, e.placing, t.players DESC, t.id LIMIT 1", ids).fetchone()
        kinds = dict(db.execute(f"SELECT name, kind FROM card WHERE name IN ({','.join('?' * len(cards_))})", list(cards_)))
        out.append(dict(
            wins=r[1], losses=r[0], ties=r[0.5], win=(r[1] + r[0.5] / 2) / n, players=players, runs=len(ids), first=first, last=last,
            best=dict(zip(("placing", "players", "event", "eventId", "date"), best)),
            # What to swap to get here from the first list.
            out=minus(kept[0], cards_) if kept else [], **{"in": minus(cards_, kept[0]) if kept else []},
            cards=[dict(name=c, count=k, kind=kinds[c], ref=refs[c]) for c, k in sorted(cards_.items(), key=lambda x: (-x[1], x[0]))]))
        kept.append(cards_)
        if len(out) == limit:
            break
    return out


def write_json(path, data, indent=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=indent, separators=None if indent else (",", ":")) + "\n")


def rounded(x):
    if isinstance(x, float):
        return round(x, 4)
    if isinstance(x, dict):
        return {k: rounded(v) for k, v in x.items()}
    return [rounded(v) for v in x] if isinstance(x, list) else x


def export():
    db = sqlite3.connect(DB)
    names = dict(db.execute("SELECT id, name FROM deck"))
    refs = dict(db.execute("SELECT name, ref FROM card"))
    # Weekly history uses everything on record, not only the current window.
    weeks = defaultdict(dict)
    totals = Counter()
    monday = "date(day, '-6 days', 'weekday 1')"
    for wk, deck, n in db.execute(f"SELECT {monday} w, deck, count(*) FROM entry GROUP BY 1, 2"):
        weeks[deck][wk] = dict(start=wk, players=n)
        totals[wk] += n
    for wk, deck, n, win in db.execute(f"SELECT {monday} w, deck, count(*), avg(result) FROM match GROUP BY 1, 2"):
        weeks[deck][wk].update(n=n, win=win)
    first, last = keep_recent(db)
    first = db.execute("SELECT min(date) FROM tournament").fetchone()[0]
    entries = db.execute("SELECT count(*) FROM entry").fetchone()[0]
    count = dict(db.execute("SELECT deck, count(*) FROM entry GROUP BY deck"))
    shares = {d: n / entries for d, n in count.items()}
    # Popularity in the last 7 days against the 7 days before.
    week_ago = (date.fromisoformat(last) - timedelta(days=6)).isoformat()
    two_ago = (date.fromisoformat(last) - timedelta(days=13)).isoformat()
    recent, before = (dict(db.execute("SELECT deck, 1.0*count(*)/sum(count(*)) OVER () FROM entry WHERE day>=? AND day<? GROUP BY deck", span))
                      for span in ((week_ago, "9999"), (two_ago, week_ago)))
    has_before = db.execute("SELECT min(day)<=? FROM entry", (two_ago,)).fetchone()[0]

    decks = []
    folder = SITE_DATA / "decks"
    for old in folder.glob("*.json"):
        old.unlink()
    rows = db.execute("SELECT deck, count(*) n, avg(result) FROM match WHERE deck<>'other' GROUP BY deck HAVING n>=? "
                      "ORDER BY (SELECT count(*) FROM entry e WHERE e.deck=match.deck) DESC", (CONFIG["min_deck_matches"],)).fetchall()
    shown = {r[0] for r in rows}
    for did, n, win in rows:
        weak, part = weakness_of(db, did)
        d = dict(id=did, name=names[did], n=n, players=count[did], share=shares[did], win=win,
                 weak=weak if part >= 0.5 else None,
                 trend=recent.get(did, 0) - before.get(did, 0) if has_before else None)
        vs = [dict(id=o, name=names[o], n=k, win=w, share=shares.get(o, 0)) for o, k, w in db.execute(
            "SELECT opp_deck, n, win FROM matchup WHERE deck=? AND n>=10 AND opp_deck<>'other' ORDER BY n DESC, opp_deck", (did,)) if o in shown and o != did]
        decks.append(dict(d, vs=vs))
        write_json(folder / f"{did}.json", rounded(dict(
            d, vs=vs, advice=advice(db, did, names, shares), tech=tech_groups(db, did), lists=best_lists(db, did, refs),
            weeks=[dict(w, share=w["players"] / totals[k]) for k, w in sorted(weeks[did].items()) if w.get("n")],
            cards=[dict(name=c, avg=a, share=s, kind=k, ref=r) for c, a, s, k, r in db.execute(
                "SELECT u.card, u.avg_count, u.share, c.kind, c.ref FROM uses u JOIN card c ON c.name=u.card "
                "WHERE u.deck=? AND u.share>=0.1 ORDER BY u.share DESC, u.avg_count DESC, u.card", (did,))])))
    matches = db.execute("SELECT count(*) FROM match").fetchone()[0] // 2
    events = db.execute("SELECT count(*) FROM tournament").fetchone()[0]
    write_json(SITE_DATA / "site.json", rounded(dict(first=first, last=last, events=events, matches=matches, players=entries,
                                                     minPlayers=MIN_PLAYERS, decks=decks)))
    used = defaultdict(list)
    for deck, card, share, avg in db.execute("SELECT deck, card, share, avg_count FROM uses WHERE share>=0.1 AND lists>=5 ORDER BY lists DESC, deck"):
        if deck in shown:
            used[card].append(dict(id=deck, name=names[deck], share=share, avg=avg))
    total_lists = db.execute("SELECT count(*) FROM entry WHERE has_list").fetchone()[0]
    write_json(SITE_DATA / "cards.json", rounded([dict(name=n, kind=k, ref=r, type=t, hp=h, weak=w if w != "none" else None, share=c / total_lists, decks=used[n])
        for n, k, r, t, h, w, c in db.execute("SELECT c.name, c.kind, c.ref, c.type, c.hp, c.weakness, count(*) n FROM card c JOIN entry_card e ON e.card=c.name "
                                             "GROUP BY c.name ORDER BY n DESC, c.name") if used[n]]))
    db.rollback()  # the window was only for this export
    print(f"{len(decks)} decks, {matches} matches, {events} tournaments, {first} to {last}")


def sprites():
    """Copy the Pokémon sprites of the decks on the site, so visitors load them from the site itself.
    A deck without a sprite is shown by name only, so a failed download never stops an update."""
    icons = json.loads(ICONS.read_text()) if ICONS.exists() else {}
    SPRITES.mkdir(parents=True, exist_ok=True)
    out = {}
    for deck in json.loads((SITE_DATA / "site.json").read_text())["decks"]:
        found = []
        for name in icons.get(deck["id"], []):
            if not re.fullmatch(r"[a-z0-9-]+", name):
                continue
            path = SPRITES / f"{name}.png"
            try:
                if not path.exists():
                    body = get(f"{SPRITE_URL}/{name}.png", binary=True)
                    if body[:8] != b"\x89PNG\r\n\x1a\n":
                        raise ValueError("not a PNG")
                    path.write_bytes(body)
                head = path.read_bytes()[16:24]
            except (OSError, ValueError, RuntimeError) as e:
                print(f"no sprite for {name}: {e}")
                continue
            found.append(dict(name=name, w=int.from_bytes(head[:4], "big"), h=int.from_bytes(head[4:], "big")))
        if found:
            out[deck["id"]] = found
    write_json(SITE_DATA / "sprites.json", out)
    print(f"sprites for {len(out)} decks")


def improve(name):
    db = sqlite3.connect(DB)
    row = db.execute("SELECT id, name FROM deck WHERE lower(name)=lower(?) OR id=?", (name, name)).fetchone()
    if not row:
        near = [r[0] for r in db.execute("SELECT name FROM deck WHERE name LIKE ? LIMIT 8", (f"%{name}%",))]
        sys.exit(f"no deck called {name!r}." + (f" Did you mean: {', '.join(near)}?" if near else ""))
    deck, name = row
    keep_recent(db)
    n, win = db.execute("SELECT count(*), avg(result) FROM match WHERE deck=?", (deck,)).fetchone()
    if not n:
        sys.exit(f"no recent matches for {name}")
    entries = db.execute("SELECT count(*) FROM entry").fetchone()[0]
    shares = {d: k / entries for d, k in db.execute("SELECT deck, count(*) FROM entry GROUP BY deck")}
    print(f"{name}: {win:.1%} over {n} matches\n\nMATCHUPS THAT COST THE MOST")
    for a in advice(db, deck, dict(db.execute("SELECT id, name FROM deck")), shares):
        print(f"  {a['name']:30}{a['win']:4.0%} of {a['n']:<5}" + (f"weak to {a['weak']}; other decks run {', '.join(x['name'] for x in a['attackers']) or 'nothing small of that type'}" if a["weak"] else ""))
        for h in a["helped"]:
            print(f"      {h['card']} helped: {h['lift']:+.0%} +-{h['se']:.0%} ({h['players']} players)")
    titles = dict(staples="KEEP (lists that skip these do worse)", tryout="WORTH A TRY", doubt="QUESTION THESE")
    for key, items in tech_groups(db, deck).items():
        print("\n" + titles[key])
        for t in items:
            print(f"  {t['card']:28}{t['lift']:+6.1%} +-{t['se']:.1%}  in {t['share']:.0%} of lists, {t['players']} players")
    db.rollback()


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = p.add_subparsers(dest="cmd", required=True)
    f = s.add_parser("fetch")
    f.add_argument("--days", type=int, default=14)
    f.add_argument("--max-new", type=int, default=40)
    for c in ("build", "cards", "export", "sprites"):
        s.add_parser(c)
    s.add_parser("improve").add_argument("deck")
    a = p.parse_args()
    {"fetch": lambda: fetch(a.days, a.max_new), "improve": lambda: improve(a.deck)}.get(a.cmd, globals()[a.cmd])()
