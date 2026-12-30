"""Pokémon TCG meta knowledge graph.

Decks and cards are the nodes. Tournament results are the edges.

    python3 graph/meta.py fetch [--days 14] [--max-new 40]   save new tournaments to graph/events/
    python3 graph/meta.py japan                              save City League lists to graph/japan/, for the dates in config.json
    python3 graph/meta.py build                              rebuild graph/meta.db from the saved files
    python3 graph/meta.py cards                              look up details for newly popular cards
    python3 graph/meta.py export                             write the website's data files
    python3 graph/meta.py sprites                            copy the deck sprites the website shows
    python3 graph/meta.py pictures                           save new card pictures and copy those the website shows
    python3 graph/meta.py improve "N's Zoroark"              deck advice in the terminal

Standard library only. graph/events/, graph/japan/, graph/cards.json, graph/icons.json and graph/pictures/ are the
permanent record and belong in git.
Everything else can be rebuilt from them.
"""
import argparse, gzip, hashlib, html, json, math, re, shutil, sqlite3, ssl, sys, time, urllib.error, urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
EVENTS = HERE / "events"
CARDS = HERE / "cards.json"
ICONS = HERE / "icons.json"
PICTURES = HERE / "pictures"
JAPAN = HERE / "japan"
LISTS = HERE.parent / "content" / "lists"
DB = HERE / "meta.db"
SITE_DATA = HERE.parent / "apps" / "web" / "data"
SPRITES = HERE.parent / "apps" / "web" / "public" / "sprites"
SITE_PICTURES = HERE.parent / "apps" / "web" / "public" / "pictures"
CONFIG = json.loads((HERE / "config.json").read_text())

API = "https://play.limitlesstcg.com/api/tournaments"
SPRITE_URL = "https://r2.limitlesstcg.net/pokemon/gen9"
DATABASE = "https://limitlesstcg.com"
PICTURE_URL = "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci"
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


LEAGUE = re.compile(r'<tr data-date="([^"]+)" data-city="([^"]*)".*?/tournaments/jp/(\d+)"', re.S)
LIST_CARD = re.compile(r'<div class="decklist-card"[^>]*? data-set="([^"]+)" data-number="([^"]+)"[^>]*? data-type="([^"]+)"'
                       r'[^>]*? data-name="([^"]+)".*?card-count">(\d+)<', re.S)


def league_entries(page):
    """The players on a City League page: hashed player, placing, deck icons and the number of their list."""
    out = []
    for row in re.findall(r"<tr>(.*?)</tr>", page, re.S):
        placing = re.search(r"<td>(\d+)</td>", row)
        if placing:
            player = re.search(r"/players/jp/(\w+)", row)
            list_ = re.search(r"/decks/list/jp/(\d+)", row)
            out.append([hashlib.sha256(player[1].encode()).hexdigest()[:10] if player else None, int(placing[1]),
                        " ".join(re.findall(r'class="pokemon"[^>]* alt="([^"]+)"', row)), list_[1] if list_ else None])
    return out


def league_list(page):
    """The cards on a deck list page, or nothing when it isn't a full 60 cards."""
    found = [(kind, html.unescape(name), set_, number, int(n)) for set_, number, kind, name, n in LIST_CARD.findall(page)]
    return found if sum(c[4] for c in found) == 60 else []


def japan():
    """Save the top finishers of every Japanese City League between two dates, with their lists.
    Only the top 16 is published and no matches, so this data has no win rates."""
    span = CONFIG["japan"]
    leagues, page = {}, 1
    while True:
        found = LEAGUE.findall(get(f"{DATABASE}/tournaments/jp?show=100&page={page}"))
        leagues.update((i, (day, city)) for day, city, i in found if span["from"] <= day <= span["to"])
        if not found or found[-1][0] < span["from"]:
            break
        page += 1
    todo = [i for i in leagues if not (JAPAN / f"{leagues[i][0]}_{i}.json.gz").exists()]
    print(f"{len(leagues)} City Leagues, {len(todo)} new", flush=True)
    with ThreadPoolExecutor(4) as pool:
        for i in todo:
            entries = league_entries(get(f"{DATABASE}/tournaments/jp/{i}"))
            pages = pool.map(lambda e: get(f"{DATABASE}/decks/list/jp/{e[3]}") if e[3] else "", entries)
            index = {}
            for e, page in zip(entries, pages):
                cards_ = league_list(page)
                if not cards_:
                    print(f"no full list for place {e[1]} of {i}", flush=True)
                e.append([x for *card, n in cards_ for x in (index.setdefault(tuple(card), len(index)), n)])
            save_event(dict(id=i, date=leagues[i][0], city=html.unescape(leagues[i][1]), cards=[list(c) for c in index], entries=entries), JAPAN)
            print(*leagues[i], len(entries), flush=True)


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
    Basics that are only there to evolve. Solrock and others whose attacks ignore Weakness don't count."""
    rows = db.execute(
        "SELECT c.name, count(*) d, c.text FROM card c JOIN uses u ON u.card=c.name WHERE c.type=? AND c.text LIKE '%Pokémon - Basic%' "
        "AND c.hp>=100 AND u.avg_count<=2 AND u.share>=0.1 AND u.lists>=10 GROUP BY c.name HAVING d>=3 ORDER BY d DESC, c.name", (type_,))
    return [dict(name=n, decks=d) for n, d, text in rows if any(map(uses_weakness, moves(text)[1]))][:4]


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
    differ = lambda a, b: sum(max(0, n - b.get(c, 0)) for c, n in a.items())
    out, kept = [], []
    for _, n, key, ids, r in scored:
        cards_ = dict(key)
        if any(differ(cards_, other) < apart for other in kept):
            continue
        marks = ",".join("?" * len(ids))
        players, first, last = db.execute(f"SELECT count(DISTINCT player), min(day), max(day) FROM entry WHERE id IN ({marks})", ids).fetchone()
        best = db.execute(f"SELECT e.placing, t.players, t.name, t.id, t.date FROM entry e JOIN tournament t ON t.id=e.tournament "
                          f"WHERE e.id IN ({marks}) ORDER BY e.placing IS NULL, e.placing, t.players DESC, t.id LIMIT 1", ids).fetchone()
        kinds = dict(db.execute(f"SELECT name, kind FROM card WHERE name IN ({','.join('?' * len(cards_))})", list(cards_)))
        out.append(dict(
            wins=r[1], losses=r[0], ties=r[0.5], win=(r[1] + r[0.5] / 2) / n, players=players, runs=len(ids), first=first, last=last,
            best=dict(zip(("placing", "players", "event", "eventId", "date"), best)),
            cards=[dict(name=c, count=k, kind=kinds[c], ref=refs[c]) for c, k in sorted(cards_.items(), key=lambda x: (-x[1], x[0]))]))
        kept.append(cards_)
        if len(out) == limit:
            break
    return out


# ---------------------------------------------------------------- Japan

def overlap(a, b):
    """How many cards two lists share. Works for average lists too."""
    return sum(min(n, b.get(c, 0)) for c, n in a.items())


def matcher(db, per_deck=200, near=7, least=38):
    """A function that names the deck of a list, by the online lists it shares most cards with.

    City Leagues have no deck names, only icons, and those don't follow the names used online. Lists that
    share fewer than `least` cards with every online list are a deck that nobody plays online: None."""
    known = defaultdict(list)
    for deck, e in db.execute("SELECT deck, id FROM entry WHERE has_list AND deck<>'other' ORDER BY day DESC, id"):
        if len(known[deck]) < per_deck:
            known[deck].append(e)
    lists = defaultdict(dict)
    wanted = {e for ids in known.values() for e in ids}
    for e, card, n in db.execute("SELECT entry, card, count FROM entry_card"):
        if e in wanted:
            lists[e][card] = n
    average = {}
    for deck, ids in known.items():
        total = Counter()
        for e in ids:
            total.update(lists[e])
        average[deck] = {c: n / len(ids) for c, n in total.items()}

    def name(cards_):
        likely = sorted(average, key=lambda d: (-overlap(cards_, average[d]), d))[:5]
        best = sorted(((overlap(cards_, lists[e]), d) for d in likely for e in known[d]), reverse=True)[:near]
        if not best or best[0][0] < least:
            return None
        return Counter(d for o, d in best if o >= best[0][0] - 3).most_common(1)[0][0]

    return name


def icon_name(icons):
    """'sharpedo-mega pecharunt' is 'Mega Sharpedo Pecharunt'."""
    words = [("Mega " if i.endswith("-mega") else "") + i.removesuffix("-mega").replace("-", " ").title() for i in icons.split()]
    return " ".join(words) or "Unknown"


def top_lists(found, limit=3, apart=4):
    """The best finishes of a deck, at least `apart` cards from each other.
    Between equal finishes, the one with most other lists close to it comes first: it is less of a one-off."""
    close = lambda f: sum(60 - overlap(f["cards"], o["cards"]) < apart for o in found)
    out = []
    for f in sorted(found, key=lambda f: (f["placing"], -close(f), f["event"]["id"])):
        if all(60 - overlap(f["cards"], o["cards"]) >= apart for o in out):
            out.append(f)
            if len(out) == limit:
                break
    return out


def leagues(db, names, refs, min_spots=5):
    """What the saved City Leagues say: every deck's top 16 spots, and the best lists of each deck."""
    span = CONFIG["japan"]
    events = [load_event(p) for p in sorted(JAPAN.glob("*.json.gz")) if span["from"] <= p.name[:10] <= span["to"]]
    name = matcher(db) if events else None
    found, icons = defaultdict(list), defaultdict(Counter)
    kinds, refs = {}, dict(refs)
    for ev in events:
        for _, placing, icon, list_, flat in ev["entries"]:
            cards_ = Counter()
            for i, n in zip(flat[::2], flat[1::2]):
                kind, card, set_, number = ev["cards"][i]
                cards_[card] += n
                kinds[card] = kind
                refs.setdefault(card, f"{set_}/{number}")
            deck = name(cards_) if cards_ else None
            # The same two icons in another order are the same deck.
            deck = deck or "jp-" + "-".join(sorted(icon.split()))
            icons[deck][icon] += 1
            found[deck].append(dict(placing=placing, list=list_, event=ev, cards=cards_))
    spots = sum(map(len, found.values()))
    rows, lists = [], {}
    for deck, all_ in sorted(found.items(), key=lambda x: (-len(x[1]), x[0])):
        icon = icons[deck].most_common(1)[0][0]
        row = dict(id=deck, name=names.get(deck) or icon_name(icon), icons=icon.split(), spots=len(all_), share=len(all_) / spots,
                   wins=sum(f["placing"] == 1 for f in all_))
        if len(all_) >= min_spots:
            rows.append(row)
        lists[deck] = dict(spots=row["spots"], share=row["share"], wins=row["wins"], lists=[
            dict(placing=f["placing"], city=f["event"]["city"], date=f["event"]["date"], eventId=f["event"]["id"], listId=f["list"],
                 cards=[dict(name=c, count=n, kind=kinds[c], ref=refs[c]) for c, n in sorted(f["cards"].items(), key=lambda x: (-x[1], x[0]))])
            for f in top_lists([f for f in all_ if f["cards"]])])
    days = [ev["date"] for ev in events]
    return dict(first=min(days, default=None), last=max(days, default=None), events=len(events), spots=spots, decks=rows), lists


# ---------------------------------------------------------------- how one deck beats another
# These rules only read what the cards say, so they hold however few matches there are.

LETTERS = dict(Grass="G", Fire="R", Water="W", Lightning="L", Psychic="P", Fighting="F", Darkness="D", Metal="M")
WORD = r"(?:[A-Z][^\s.]*|of|the|and|to|a|in|on|for)"
COST = re.compile(r"(?<=[^\[] )([GRWLPFDMC]{1,5}|0) (?=[A-Z])")
HEAD = re.compile(rf"({WORD}(?: {WORD}){{0,4}}?) (\d{{2,3}})([+×-]?)(?: |$)")
WALL = "Prevent all damage done to this Pokémon by attacks from your opponent's Pokémon ex"
SHIELD = "Prevent all effects of attacks used by your opponent's Pokémon done to the Pokémon this card is attached to"
COUNTERS = re.compile(r"(?:[Pp]ut|[Pp]lace|[Mm]ove) (?:up to )?(\d+) damage counters (?:from 1 of your Pokémon to|on) (?:your opponent's Benched|(?:1|each) of your opponent's Pokémon)")
STEADY = "Prevent all effects of your opponent's Pokémon's attacks and Abilities done to this Pokémon"
IGNORES = "any effects on your opponent's Active"


def and_(names):
    names = list(names)
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def prizes(name):
    return 3 if name.startswith("Mega ") and name.endswith(" ex") else 2 if name.endswith(" ex") else 1


def moves(text):
    """Split a Pokémon's text into what comes before its attacks and the attacks: cost, name, damage, sign, effect.
    Attacks without a damage number have no name either, because the page doesn't mark where it ends."""
    body = text.split(" Weakness:")[0]
    starts = list(COST.finditer(body))
    out = []
    for a, b in zip(starts, [*starts[1:], None]):
        part = body[a.end():b and b.start()]
        h = HEAD.match(part)
        out.append((a[1], h and h[1], int(h[2]) if h else 0, h[3] if h else "", part[h.end():] if h else part))
    return body[:starts[0].start()] if starts else body, out


def profile(db, deck):
    """What a deck is made of: `all` its usual cards, `energy` the types it can pay for, and `main`, the
    Pokémon that do the fighting: played in numbers, not evolving further, with an attack the deck can use."""
    rows = [dict(name=n, share=s, avg=a, kind=k, type=t, hp=hp or 0, weak=w, text=x or "") for n, s, a, k, t, hp, w, x in db.execute(
        "SELECT c.name, u.share, u.avg_count, c.kind, c.type, c.hp, c.weakness, c.text FROM uses u JOIN card c ON c.name=u.card "
        "WHERE u.deck=? AND u.share>=0.3 ORDER BY u.share*u.avg_count DESC, c.name", (deck,))]
    energy = set()
    for c in rows:
        if c["kind"] == "energy":
            basic = LETTERS.get(c["name"].removesuffix(" Energy"))
            energy |= {basic} if basic else set(LETTERS.values()) if "every type" in c["text"] else set(re.findall(r"\[ (\w) \]", c["text"]))
    usual = {c["name"]: c for c in rows if c["share"] >= 0.5}
    pokemon = [c for c in usual.values() if c["kind"] == "pokemon"]
    for c in pokemon:
        before, attacks = moves(c["text"])
        c["ability"] = before.partition("Ability:")[2]
        c["attacks"] = [a for a in attacks if set(a[0]) - {"C", "0"} <= energy]
        c["stage2"] = " - Stage 2 " in before
        c["costs"], c["borrows"] = {a[1]: a[0] for a in c["attacks"]}, {}
        c["resists"] = (re.search(r"Resistance: (\w+)", c["text"]) or [0, None])[1]
        # N's Zoroark ex attacks with whatever the other N's Pokémon know, without paying for it.
        if c["attacks"] and "Choose 1 of your Benched N's Pokémon's attacks" in c["text"]:
            cost = c["attacks"][0][0]
            c["borrows"] = {a[1]: o["name"] for o in pokemon if o is not c and o["name"].startswith("N's ") for a in moves(o["text"])[1]}
            c["attacks"] = [a for o in pokemon if o is not c and o["name"].startswith("N's ") for a in moves(o["text"])[1]]
            c["costs"] = {a[1]: cost for a in c["attacks"]}
    main = [c for c in pokemon if c["avg"] >= 1.5 and (c["hp"] >= 100 or c["hp"] >= 70 and c["avg"] >= 2.5 and " - Stage " in c["text"]) and c["attacks"]
            and any(not a[1] or a[2] >= 70 or a[3] for a in c["attacks"])  # Munkidori is there for its Ability
            and not any(f"Evolves from {c['name']} " in o["text"] for o in pokemon)]
    return dict(all=usual, main=main, energy=energy, pokemon=pokemon)


def uses_weakness(attack):
    """Whether an attack does damage that Weakness doubles. Damage counters are not damage."""
    _, _, base, _, effect = attack
    return "affected by Weakness" not in effect and bool(base or re.search(r"\d+ (?:more )?damage(?! counter)", effect))


def doubles(card, foe):
    """The attacks of a Pokémon that `foe` takes double damage from."""
    walled = WALL in foe["text"] and prizes(card["name"]) > 1
    return [a for a in card["attacks"] if foe["weak"] == card["type"] and uses_weakness(a) and not (walled and IGNORES not in a[4])]


def damage(card, attack, foe):
    """The least an attack does to a Pokémon, or 0 when that depends on something we can't know."""
    _, _, base, sign, effect = attack
    if sign == "×" or "attack does nothing" in effect:
        return 0
    if WALL in foe["text"] and prizes(card["name"]) > 1 and IGNORES not in effect:
        return 0
    if "affected by Weakness or Resistance" in effect:
        return base
    return max(0, base * (2 if attack in doubles(card, foe) else 1) - (30 if foe["resists"] == card["type"] else 0))


def hits(me, hp_of, foe):
    """Fewest attacks any main Pokémon of a deck needs to knock out `foe`, as (hits, card, attack)."""
    return min(((-(-hp_of // d), c["name"], a[1]) for c in me["main"] for a in c["attacks"] if (d := damage(c, a, foe))), default=None)


def counters(card):
    """Damage counters a Pokémon can put on the Bench: (how many, whether an attack does it)."""
    found = [(int(m[1]), False)] if (m := COUNTERS.search(card["ability"])) else []
    return found + [(int(m[1]), True) for a in card["attacks"] if (m := COUNTERS.search(a[4]))]


def answers(me, foe):
    """Cards any deck could play that do something special against `foe`: (card, targets, what it does)."""
    out = []
    placing = [c["name"] for c in foe["pokemon"] if counters(c)]
    if placing and not any(counters(c) for c in me["pokemon"]):
        out.append(("Battle Cage", placing[:3], f"Stops {and_(placing[:3])} from putting damage counters on your Bench."))
    if not any(c["stage2"] for c in me["main"]):
        for c in foe["main"]:
            now, then = hits(me, c["hp"], c), hits(me, c["hp"] - 30, c)
            if c["stage2"] and now and then[0] < now[0]:
                out.append(("Gravity Mountain", [c["name"]], f"Stage 2 Pokémon lose 30 HP. {then[1]} then knocks out {c['name']} in {then[0]} "
                                                             f"{'hit' if then[0] == 1 else 'hits'} with {then[2]}, not {now[0]}."))
                break
    colorless = lambda deck: [c["name"] for c in deck["pokemon"] if c["type"] == "Colorless" and c["ability"] and c["avg"] >= 1.5]
    if colorless(foe) and not colorless(me):
        off = colorless(foe)[:3]
        out.append(("Team Rocket's Watchtower", off, f"Switches off the {'Ability' if len(off) == 1 else 'Abilities'} of {and_(off)}."))
    dragons = [c["name"] for c in foe["main"] if c["type"] == "Dragon"]
    if dragons and "P" in me["energy"]:
        out.append(("Lillie's Clefairy ex", dragons, f"Makes {and_(dragons)} weak to Psychic, so Psychic attacks do double damage."))
    return out


def links(me, foe):
    """What the usual cards of one deck do to the usual cards of the other: one entry per card."""
    out = []
    ex = [c["name"] for c in foe["main"] if prizes(c["name"]) > 1]
    walls = [c["name"] for c in foe["all"].values() if WALL in c["text"]]
    through = {c["name"]: a[1] for c in foe["main"] for a in c["attacks"] if IGNORES in a[4]}
    for c in me["all"].values():
        if WALL in c["text"] and ex:
            but = [f"{through[n]} from {n}" for n in ex[:3] if n in through]
            out.append((c["name"], ex[:3], f"Takes no damage from the attacks of {and_(ex[:3])}, because {'it is a' if len(ex[:3]) == 1 else 'they are'} Pokémon ex."
                                           + (f" The exception is {and_(but)}." if but else "")))
        if SHIELD in c["text"]:
            by = [f["name"] for f in foe["pokemon"] if any(attack for _, attack in counters(f))]
            if by:
                out.append((c["name"], by, f"A Pokémon with it attached can't get damage counters from the attacks of {and_(by)}."))
    if walls:
        for c in me["pokemon"]:
            name = next((a[1] for a in c["attacks"] if IGNORES in a[4]), None)
            if name:
                out.append((c["name"], walls, f"{name} ignores effects, so it damages {and_(walls)} too."))
            elif counters(c):
                out.append((c["name"], walls, f"Its damage counters aren't attack damage, so the Ability of {and_(walls)} doesn't stop them."))
            elif c in me["main"] and prizes(c["name"]) == 1 and any(a[2] >= 90 or a[3] for a in c["attacks"]):
                out.append((c["name"], walls, f"Isn't a Pokémon ex, so it can damage {and_(walls)}."))
    for c in me["main"]:
        double = {f["name"]: doubles(c, f) for f in foe["main"] if doubles(c, f)}
        weak = list(double)[:3]
        best = {}
        for f in foe["main"]:
            a = next((a for a in sorted(c["attacks"], key=lambda a: len(a[0])) if damage(c, a, f) >= f["hp"]), None)
            if a:
                best.setdefault(a[1], []).append(f["name"])
        text = []
        if weak:
            # Name the attacks when only some of them are doubled.
            some = [a[1] for a in c["attacks"] if a[1] and any(a in double[w] for w in weak)]
            every = all(a in double[w] for w in weak for a in c["attacks"] if a[2] or uses_weakness(a))
            text.append(f"{and_(weak)} {'is' if len(weak) == 1 else 'are'} weak to {c['type']} and {'takes' if len(weak) == 1 else 'take'} "
                        f"double damage from {'it' if every or not some else and_(some)}.")
        text += [f"{attack} knocks out {and_(names[:3])} in one hit." for attack, names in best.items()]
        # The opponent's most played fighter, when it takes two hits.
        first = foe["main"][0] if c is me["main"][0] and foe["main"] else None
        two = next((a[1] for a in c["attacks"] if first and first["hp"] / 2 <= damage(c, a, first) < first["hp"]), None)
        if two and first["name"] not in sum(best.values(), []):
            text.append(f"{two} knocks out {first['name']} in two hits.")
            best[two] = [first["name"], *best.get(two, [])]
        if text:
            out.append((c["name"], list(dict.fromkeys(weak + [n for names in best.values() for n in names[:3]])), " ".join(text)))
    for c in me["pokemon"]:
        most = max((n for n, _ in counters(c)), default=0)
        small = [f["name"] for f in foe["pokemon"] if f["hp"] <= 10 * most and STEADY not in f["text"]]
        if small:
            out.append((c["name"], small[:3], f"Its {most} damage counters are enough to knock out {and_(small[:3])} on the Bench."
                                               + (" Using them knocks it out too." if "this Pokémon is Knocked Out" in c["ability"] else "")))
    out += [a for a in answers(me, foe) if a[0] in me["all"]]
    if me["main"] and prizes(me["main"][0]["name"]) == 1 and ex and len(ex) == len(foe["main"]):
        most = max(ex, key=prizes)
        out.append((me["main"][0]["name"], [most], f"Gives up 1 Prize card when it is knocked out. {most} gives up {prizes(most)}."))
    cards = {}
    for card, to, text in out:
        c = cards.setdefault(card, dict(card=card, to=[], text=[]))
        c["to"] += [t for t in to if t not in c["to"]]
        c["text"].append(text)
    return [dict(c, text=" ".join(c["text"])) for c in list(cards.values())[:6]]


TYPES = dict({v: k for k, v in LETTERS.items()}, C="Colorless", N="Dragon")


def spell(text, card):
    """Card text as a sentence about one card: Energy symbols become words."""
    return re.sub(r"\[ (\w) \]", lambda m: TYPES.get(m[1], m[1]), text).replace("this Pokémon", card)


def most(unit):
    """How many of something an attack can be expected to count."""
    if "heads" in unit:
        return 0
    return 3 if "Prize card" in unit else 10 if "card in your hand" in unit else 6


def knockout(card, attack, foe):
    """How an attack knocks out `foe`: (hits, what it needs or None). None when it can't within three hits."""
    _, name, base, sign, effect = attack
    if WALL in foe["text"] and prizes(card["name"]) > 1 and IGNORES not in effect:
        return None
    if "attack does nothing" in effect:
        return None
    fixed = damage(card, attack, foe)
    times = 2 if attack in doubles(card, foe) else 1
    if not name:  # Powerful Hand of Alakazam is the one attack without a damage number that wins games this way.
        hand = re.match(r"(.+?) Place (\d+) damage counters on your opponent's Active Pokémon for each (card in your hand)", effect)
        for n in (1, 2, 3) if hand and STEADY not in foe["text"] else ():
            count = -(-foe["hp"] // (n * 10 * int(hand[2])))
            if count <= most(hand[3]):
                return n, f"{hand[1]} places {hand[2]} damage counters for each {hand[3]}. This takes {count}{' each time' if n > 1 else ''}."
        return None
    options = [(-(-foe["hp"] // fixed), None)] if fixed else []
    each = re.search(r"does (\d+) (?:more )?damage for each (.+?)(?: \(|\.|$)", effect)
    if each:
        unit = spell(each[2], card["name"]).replace("you discarded in this way", "you discard for it")
        limit = re.search(r"[Dd]iscard up to (\d+)", effect)
        top = min(most(unit), int(limit[1])) if limit else most(unit)
        for n in (1, 2, 3):
            missing = -(-foe["hp"] // n) - fixed
            count = -(-missing // (int(each[1]) * times))
            if 0 < count <= top:
                options.append((n, f"{name} does {each[1]} {'more ' if sign == '+' else ''}for each {unit}. This takes {count}{' each time' if n > 1 else ''}."))
                break
    more = re.search(r"(If [^.]+?|You may [^.]+?),? (?:this attack does|and have this attack do) (\d+) more damage(?! for each)", effect)
    if more:
        why = spell(more[1], card["name"])
        why = f"if {why[3:]}" if why.startswith("If ") else f"when you {why.removeprefix('You may ')}"
        options.append((-(-foe["hp"] // (fixed + int(more[2]) * times)), f"That counts the {more[2]} extra damage it does {why}."))
    # A sure knockout beats one that needs something, when both take as many hits.
    best = min(options, key=lambda o: (o[0], o[1] is not None), default=None)
    return best if best and best[0] <= 3 else None


def route(me, foe):
    """The fewest attacks that take 6 Prize cards, going by the usual cards of both decks.

    The opponent's fighters come to the Active Spot by themselves. Anything else has to be brought there with
    Boss's Orders, so a deck can only do that as often as it plays the card."""
    fighters = [c["name"] for c in foe["main"]]
    # A Pokémon the opponent's fighters can't damage should do the work, however slow it is.
    safe = {c["name"] for c in me["main"] if WALL in c["text"] and foe["main"] and all(
        prizes(f["name"]) > 1 and not any(IGNORES in a[4] for a in f["attacks"]) for f in foe["main"])}
    ways = {}
    for f in foe["pokemon"]:
        # An attack that needs something counts as one Energy more expensive.
        found = [(c["name"] not in safe, k[0], len(c["costs"][a[1]]) + (k[1] is not None), i, c, a, k[1])
                 for i, c in enumerate(me["main"]) for a in c["attacks"] if (k := knockout(c, a, f))]
        if found:
            ways[f["name"]] = min(found, key=lambda w: w[:4])
    boss = me["all"].get("Boss's Orders")
    gusts = round(boss["avg"]) if boss else 0
    # Cheapest way to each number of Prize cards: (attacks, conditions, Boss's Orders, targets).
    plans = {0: (0, 0, 0, ())}
    for f in foe["pokemon"]:
        if f["name"] not in ways:
            continue
        _, hits_, *_, needs = ways[f["name"]]
        bench = f["name"] not in fighters
        for _ in range(max(1, round(f["avg"]))):
            for got, (attacks, conditions, pulled, names) in sorted(plans.items(), reverse=True):
                if got >= 6 or pulled + bench > gusts:
                    continue
                now = min(6, got + prizes(f["name"]))
                plan = (attacks + hits_, conditions + (needs is not None), pulled + bench, (*names, f["name"]))
                if now not in plans or plan[:3] < plans[now][:3]:
                    plans[now] = plan
    if 6 not in plans:
        return None
    attacks, _, _, names = plans[6]
    count = Counter(names)
    order = sorted(count, key=lambda n: (n not in fighters, prizes(n)))
    steps, users, told = [], {}, set()
    for name in order:
        _, hits_, _, _, card, attack, needs = ways[name]
        n = count[name]
        users.setdefault(card["name"], (card, []))[1].append(attack)
        move = attack[1] or attack[4].split(" Place ")[0]
        text = [f"{move} from {card['name']} does it in {'one hit' if hits_ == 1 else f'{hits_} hits'}{' each' if n > 1 else ''}."]
        if name not in fighters:
            text.append("Bring it up with Boss's Orders if it stays on the Bench.")
        if needs:
            text.append(needs)
        if (card["name"], attack[1]) not in told:
            if m := re.search(r"During your next turn, this Pokémon can't (attack|use attacks|use [A-Z][^.]+)\.", attack[4]):
                what = "attack" if m[1] == "use attacks" else m[1]
                text.append(f"{card['name']} can't {what} on your next turn, so have another attacker ready.")
            elif m := re.search(r"(?<!may )[Dd]iscard (all|\d+) (?:\[ \w \] )?Energy from this Pokémon", attack[4]):
                text.append(f"It discards {m[1]} of its Energy, so keep more coming.")
            told.add((card["name"], attack[1]))
        steps.append(dict(target=name, count=n, prizes=n * prizes(name), card=card["name"], hits=hits_, text=" ".join(text)))
    setup = []
    for card, used in users.values():
        cost = Counter(card["costs"][used[0][1]])
        energy = and_(f"{n} {'other' if t == 'C' else TYPES[t]}" if len(cost) > 1 or t != "C" else str(n) for t, n in cost.items() if t != "0") if set(cost) - {"0"} else "no"
        base = re.search(r"Evolves from (.+?) (?:Tera|Ability:|[GRWLPFDMC0]+ [A-Z])", card["text"])
        text = f"{f'Evolve {base[1]} into {card['name']} and attach' if base else 'Attach'} {energy} Energy{'' if base else ' to ' + card['name']}."
        if card["name"] in safe:
            text += " Their fighters are Pokémon ex and can't damage it, so attack with it as long as you can."
        lent = list(dict.fromkeys(card["borrows"][a[1]] for a in used if a[1] in card["borrows"]))
        if lent:
            text += f" Keep {and_(lent)} on your Bench: {card['name']} copies {'its' if len(lent) == 1 else 'their'} attacks."
        setup.append(text)
    fewer = [c["name"] for c in foe["all"].values() if "takes 1 fewer Prize card" in c["text"]]
    return dict(attacks=attacks, setup=setup, steps=steps, fewer=fewer[:1], extra=fighters[0] if fighters and fighters[0] in ways else None)


def how_to_win(db, deck, opp, profiles, refs):
    """What helps `deck` against `opp`, what helps `opp`, and cards `deck` could add."""
    me, foe = profiles[deck], profiles[opp]
    played = dict(db.execute("SELECT card, share FROM uses WHERE deck=?", (deck,)))
    ideas = [i for i in answers(me, foe) if i[0] not in me["all"]]
    # An attacker of a type that most of the opponent's fighters are weak to.
    weak = Counter()
    for c in foe["main"]:
        weak[c["weak"]] += c["avg"]
    type_, copies = weak.most_common(1)[0] if weak else (None, 0)
    if type_ in LETTERS and copies >= weak.total() / 2 and not any(c["type"] == type_ for c in me["main"]):
        for a in splashable(db, type_):
            text = db.execute("SELECT text FROM card WHERE name=?", (a["name"],)).fetchone()[0]
            card = dict(name=a["name"], type=type_, attacks=[m for m in moves(text)[1] if set(m[0]) - {"C", "0"} <= me["energy"]])
            to = [c["name"] for c in foe["main"] if doubles(card, c)][:3]
            if to and a["name"] not in me["all"]:
                ideas.append((a["name"], to, f"A {type_} attacker your Energy can pay for. {and_(to)} {'takes' if len(to) == 1 else 'take'} double damage from it."))
    out = dict(help=links(me, foe), risk=links(foe, me),
               ideas=[dict(card=c, to=to, text=t, share=played.get(c, 0)) for c, to, t in ideas[:4]])
    named = {n for group in out.values() for link in group for n in (link["card"], *link["to"])}
    plan = route(me, foe)
    named |= {s["target"] for s in plan["steps"]} if plan else set()
    return dict(out, route=plan, refs={n: refs[n] for n in sorted(named) if n in refs})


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
    links = SITE_DATA / "matchups"
    for old in (*folder.glob("*.json"), *links.glob("*.json")):
        old.unlink()
    rows = db.execute("SELECT deck, count(*) n, avg(result) FROM match WHERE deck<>'other' GROUP BY deck HAVING n>=? "
                      "ORDER BY (SELECT count(*) FROM entry e WHERE e.deck=match.deck) DESC", (CONFIG["min_deck_matches"],)).fetchall()
    shown = {r[0] for r in rows}
    profiles = {did: profile(db, did) for did in shown}
    japan_, in_japan = leagues(db, names, refs)
    write_json(SITE_DATA / "japan.json", rounded(japan_))
    for did, n, win in rows:
        weak, part = weakness_of(db, did)
        d = dict(id=did, name=names[did], n=n, players=count[did], share=shares[did], win=win,
                 weak=weak if part >= 0.5 else None,
                 trend=recent.get(did, 0) - before.get(did, 0) if has_before else None)
        vs = [dict(id=o, name=names[o], n=k, win=w, share=shares.get(o, 0)) for o, k, w in db.execute(
            "SELECT opp_deck, n, win FROM matchup WHERE deck=? AND n>=10 AND opp_deck<>'other' ORDER BY n DESC, opp_deck", (did,)) if o in shown and o != did]
        decks.append(dict(d, vs=vs))
        write_json(links / f"{did}.json", rounded({v["id"]: how_to_win(db, did, v["id"], profiles, refs) for v in vs}))
        write_json(folder / f"{did}.json", rounded(dict(
            d, vs=vs, advice=advice(db, did, names, shares), tech=tech_groups(db, did), lists=best_lists(db, did, refs), japan=in_japan.get(did),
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
    shown = {d["id"]: icons.get(d["id"], []) for d in json.loads((SITE_DATA / "site.json").read_text())["decks"]}
    for d in json.loads((SITE_DATA / "japan.json").read_text())["decks"]:
        shown.setdefault(d["id"], icons.get(d["id"]) or d["icons"])
    for deck, wanted in shown.items():
        found = []
        for name in wanted:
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
            out[deck] = found
    write_json(SITE_DATA / "sprites.json", out)
    print(f"sprites for {len(out)} decks")


def pictures():
    """Save a small picture of every card in the lists the website shows, once, and copy them into the website.
    A card without a picture is shown by name only, so a failed download never stops an update."""
    refs = set()
    for path in SITE_DATA.glob("decks/*.json"):
        deck = json.loads(path.read_text())
        refs |= {c["ref"] for l in deck["lists"] + (deck.get("japan") or {}).get("lists", []) for c in l["cards"]}
    for path in LISTS.glob("*.json"):
        refs |= {c["ref"] for c in json.loads(path.read_text())["cards"]}
    PICTURES.mkdir(exist_ok=True)
    SITE_PICTURES.mkdir(parents=True, exist_ok=True)
    new = shown = 0
    for ref in sorted(refs):
        if not re.fullmatch(r"\w+/\w+", ref):
            continue
        set_, number = ref.split("/")
        saved = PICTURES / f"{set_}-{number}.png"
        if not saved.exists():
            try:
                body = get(f"{PICTURE_URL}/{set_}/{set_}_{number.zfill(3)}_R_EN_SM.png", binary=True)
                if body[:8] != b"\x89PNG\r\n\x1a\n":
                    raise ValueError("not a PNG")
            except (OSError, ValueError, RuntimeError) as e:
                print(f"no picture for {ref}: {e}")
                continue
            saved.write_bytes(body)
            new += 1
            time.sleep(0.1)
        if not (SITE_PICTURES / saved.name).exists():
            shutil.copyfile(saved, SITE_PICTURES / saved.name)
        shown += 1
    print(f"{shown} of {len(refs)} card pictures, {new} new")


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
    for c in ("build", "cards", "export", "sprites", "pictures", "japan"):
        s.add_parser(c)
    s.add_parser("improve").add_argument("deck")
    a = p.parse_args()
    {"fetch": lambda: fetch(a.days, a.max_new), "improve": lambda: improve(a.deck)}.get(a.cmd, globals()[a.cmd])()
