import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import meta


def standing(player, deck, cards=()):
    return dict(player=player, deck=dict(id=deck, name=deck.title()), placing=1, record=dict(wins=1, losses=0, ties=0),
                decklist=dict(pokemon=[dict(name=n, set="AAA", number="1", count=c) for n, c in cards]) if cards else None)


def match(a, b, winner):
    return dict(player1=a, player2=b, winner=winner)


T = dict(id="t1", name="Cup", date="2026-01-05T10:00:00.000Z", players=64)


class Compact(unittest.TestCase):
    def test_keeps_results_and_hides_players(self):
        ev = meta.compact(T, [standing("ash", "fire", [("Moltres", 2)]), standing("misty", "water")],
                          [match("ash", "misty", "misty"), match("ash", "misty", 0), match("ash", "misty", -1), dict(player1="ash", winner="ash")])
        self.assertEqual(ev["matches"], [[0, 1, 0], [0, 1, 0.5]])  # double loss and bye are dropped
        self.assertNotIn("ash", str(ev["entries"]))
        self.assertEqual(ev["entries"][0][-1], [0, 2])

    def test_file_round_trip_is_stable(self):
        ev = meta.compact(T, [standing("ash", "fire")], [])
        with tempfile.TemporaryDirectory() as d:
            meta.save_event(ev, Path(d))
            path, = Path(d).iterdir()
            before = path.read_bytes()
            meta.save_event(ev, Path(d))
            self.assertEqual(before, path.read_bytes())
            self.assertEqual(meta.load_event(path), ev)


class Icons(unittest.TestCase):
    def test_adds_new_decks_and_keeps_known_ones(self):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(meta, "ICONS", Path(d) / "icons.json"):
            meta.save_icons([dict(deck=dict(id="fire", icons=["moltres"])), dict(deck=dict(id="other")), dict(deck=None)])
            meta.save_icons([dict(deck=dict(id="water", icons=["starmie", "froslass"]))])
            self.assertEqual(json.loads(meta.ICONS.read_text()), dict(fire=["moltres"], water=["starmie", "froslass"]))


class Pictures(unittest.TestCase):
    def test_downloads_once_and_survives_a_missing_picture(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "data" / "decks").mkdir(parents=True)
            (d / "lists").mkdir()
            cards = [dict(ref=r) for r in ("AAA/1", "AAA/2", "../x")]
            (d / "data" / "decks" / "fire.json").write_text(json.dumps(dict(lists=[dict(cards=cards)])))

            def get(url, binary):
                if "AAA_002" in url:
                    raise OSError("not found")
                return b"\x89PNG\r\n\x1a\n"

            with (mock.patch.multiple(meta, SITE_DATA=d / "data", LISTS=d / "lists", PICTURES=d / "saved", SITE_PICTURES=d / "site"),
                  mock.patch.object(meta, "get", side_effect=get) as calls, mock.patch("builtins.print")):
                meta.pictures()
                self.assertEqual([p.name for p in (d / "site").iterdir()], ["AAA-1.png"])
                meta.pictures()
            self.assertEqual([c.args[0][-19:] for c in calls.call_args_list], ["/AAA_001_R_EN_SM.png"[-19:]] + ["/AAA_002_R_EN_SM.png"[-19:]] * 2)


class Japan(unittest.TestCase):
    ROW = ('<tr> <td>{0}</td> <td><a href="/players/jp/000{0}">Ash</a></td> <td><a href="https://limitlesstcg.com/decks/list/jp/9{0}">'
           '<img class="pokemon" src="x.png" alt="mewtwo"><img class="pokemon" src="y.png" alt="mew-mega"></a></td> </tr>')
    CARD = ('<div class="decklist-card" data-id="1" data-set="AAA" data-number="{1}" data-lang="en" data-type="pokemon" data-name="N&#039;s {0}" >'
            ' <a class="card-link"> <span class="card-count">{2}</span> </a></div>')

    def test_reads_pages_and_hides_players(self):
        entry, = meta.league_entries("<tr> <th>#</th> </tr>" + self.ROW.format(1))
        self.assertEqual(entry[1:], [1, "mewtwo mew-mega", "91"])
        self.assertNotIn("0001", entry[0])
        page = self.CARD.format("Zorua", 1, 20) + self.CARD.format("Zoroark", 2, 40)
        self.assertEqual(meta.league_list(page), [("pokemon", "N's Zorua", "AAA", "1", 20), ("pokemon", "N's Zoroark", "AAA", "2", 40)])
        self.assertEqual(meta.league_list(self.CARD.format("Zorua", 1, 20)), [])  # not a full list

    def test_names_decks_by_their_cards(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.executescript(meta.SCHEMA)
        for e, (deck, cards) in enumerate([("fire", dict(A=40, B=20)), ("fire", dict(A=38, B=22)), ("water", dict(C=40, B=20))], 1):
            db.execute("INSERT INTO entry VALUES(?,'t','p',?,1,0,0,0,1,'2026-01-05')", (e, deck))
            db.executemany("INSERT INTO entry_card VALUES(?,?,?)", [(e, c, n) for c, n in cards.items()])
        flat = [[0, 39, 1, 21], [0, 40, 1, 20], [2, 50, 1, 10], [3, 60]]  # two fire lists, one water, one deck nobody plays online
        event = dict(id="7", date="2026-01-02", city="Shiga", cards=[["pokemon", c, "AAA", str(i)] for i, c in enumerate("ABCD")],
                     entries=[["p", i, "mew-mega" if i == 4 else "x", str(i), f] for i, f in enumerate(flat, 1)])
        with tempfile.TemporaryDirectory() as d, mock.patch.object(meta, "JAPAN", Path(d)), \
                mock.patch.dict(meta.CONFIG, japan={"from": "2026-01-01", "to": "2026-01-31"}):
            meta.save_event(event, Path(d))
            out, lists = meta.leagues(db, dict(fire="Fire"), dict(A="BBB/9"), min_spots=1)
        self.assertEqual([(d["id"], d["name"], d["spots"], d["wins"]) for d in out["decks"]],
                         [("fire", "Fire", 2, 1), ("jp-mew-mega", "Mega Mew", 1, 0), ("water", "X", 1, 0)])
        self.assertEqual((out["events"], out["spots"], out["first"]), (1, 4, "2026-01-02"))
        top, = lists["fire"]["lists"]  # the second list is one card away from the first
        self.assertEqual((top["placing"], top["city"], top["cards"][0]["ref"]), (1, "Shiga", "BBB/9"))


class Tech(unittest.TestCase):
    def test_lift_is_with_minus_without(self):
        db = sqlite3.connect(":memory:")
        db.executescript(meta.SCHEMA)
        for e in range(20):  # ten players win 60% with the card, ten win 40% without it
            has = e < 10
            db.execute("INSERT INTO entry VALUES(?,?,?,?,1,0,0,0,1,'2026-01-05')", (e + 1, "t", f"p{e}", "fire"))
            db.execute("INSERT INTO entry_card VALUES(?,?,1)", (e + 1, "Good" if has else "Bad"))
            for i in range(20):
                db.execute("INSERT INTO match VALUES('t',?,'fire','water',?,'2026-01-05')", (e + 1, float(i < (12 if has else 8))))
        meta.score_tech(db)
        lift = dict(db.execute("SELECT card, lift FROM tech WHERE opp='*'"))
        self.assertAlmostEqual(lift["Good"], 0.2)
        self.assertAlmostEqual(lift["Bad"], -0.2)


class BestLists(unittest.TestCase):
    def test_adds_up_events_and_skips_near_copies_and_losing_lists(self):
        db = sqlite3.connect(":memory:")
        db.executescript(meta.SCHEMA)
        db.execute("INSERT INTO tournament VALUES('t','Cup','2026-01-05',64)")
        for c in "ABC":
            db.execute("INSERT INTO card(name, kind, ref) VALUES(?,'pokemon','AAA/1')", (c,))
        # Each run: cards, wins, losses. The first two are the same list. The third is one card away from it.
        runs = [(dict(A=50, B=10), 15, 5), (dict(A=50, B=10), 15, 5), (dict(A=51, B=9), 12, 4),
                (dict(A=10, B=50), 5, 0), (dict(C=60), 10, 30), (dict(B=60), 4, 0)]
        for e, (cards, wins, losses) in enumerate(runs, 1):
            db.execute("INSERT INTO entry VALUES(?,'t',?,'fire',?,0,0,0,1,'2026-01-05')", (e, f"p{e}", e))
            db.executemany("INSERT INTO entry_card VALUES(?,?,?)", [(e, c, n) for c, n in cards.items()])
            db.executemany("INSERT INTO match VALUES('t',?,'fire','water',?,'2026-01-05')", [(e, 1.0)] * wins + [(e, 0.0)] * losses)
        top = meta.best_lists(db, "fire", dict.fromkeys("ABC", "AAA/1"))
        self.assertEqual([(t["wins"], t["losses"], t["players"]) for t in top], [(30, 10, 2), (5, 0, 1)])
        self.assertEqual(top[0]["best"]["placing"], 1)


class HowToWin(unittest.TestCase):
    CARDS = [
        ("Wall", "Grass", 150, "Fire", "Wall - Grass - 150 HP Pokémon - Stage 1 - Evolves from Dwebble Ability: Inn Prevent all damage done to this Pokémon by "
         "attacks from your opponent's Pokémon ex. GCC Big Scissors 120 This attack's damage isn't affected by any effects on your opponent's Active Pokémon. "
         "Weakness: Fire Resistance: none Retreat: 3"),
        ("Ghost ex", "Dragon", 320, "none", "Ghost ex - Dragon - 320 HP Pokémon - Stage 2 - Evolves from Drakloak C Jet Headbutt 70 RP Phantom Dive 200 "
         "Put 6 damage counters on your opponent's Benched Pokémon in any way you like. Weakness: none Resistance: none Retreat: 1"),
        ("Torch", "Fire", 120, "Water", "Torch - Fire - 120 HP Pokémon - Basic R Burn 80 Weakness: Water Resistance: none Retreat: 1"),
    ]

    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.executescript(meta.SCHEMA)
        for n, t, hp, weak, text in self.CARDS:
            self.db.execute("INSERT INTO card VALUES(?,'pokemon','AAA/1',?,?,?,?)", (n, t, hp, weak, text))
        self.db.execute("INSERT INTO card(name, kind, ref) VALUES('Battle Cage','trainer','AAA/2')")
        decks = dict(wall=("Wall", "Grass Energy"), ghost=("Ghost ex", "Fire Energy", "Psychic Energy"), torch=("Torch", "Fire Energy"))
        for e, (deck, cards) in enumerate(decks.items(), 1):
            self.db.execute("INSERT INTO entry VALUES(?,'t','p',?,1,0,0,0,1,'2026-01-05')", (e, deck))
            for c in cards:
                self.db.execute("INSERT OR IGNORE INTO card(name, kind, ref) VALUES(?,'energy','AAA/3')", (c,))
                self.db.execute("INSERT INTO entry_card VALUES(?,?,3)", (e, c))
        self.profiles = {d: meta.profile(self.db, d) for d in decks}

    def how(self, me, foe):
        return meta.how_to_win(self.db, me, foe, self.profiles, {})

    def test_route_takes_six_prizes(self):
        self.profiles["ghost"]["all"]["Boss's Orders"] = self.profiles["torch"]["all"]["Boss's Orders"] = dict(avg=3, text="")
        out = self.how("wall", "ghost")["route"]
        self.assertEqual([(s["target"], s["count"], s["prizes"], s["hits"]) for s in out["steps"]], [("Ghost ex", 3, 6, 3)])
        self.assertIn("can't damage it", out["setup"][0])
        self.assertIsNone(self.how("torch", "wall")["route"])  # three copies give up only 3 Prize cards

    def test_attacks_that_count_something(self):
        def pokemon(name, *attacks):
            return dict(name=name, type="Fire", weak="none", resists=None, hp=200, text="", attacks=list(attacks))
        foe = pokemon("Foe")
        blast = ("R", "Blast", 40, "+", "This attack does 60 more damage for each Adventure card in your discard pile.")
        self.assertEqual(meta.knockout(pokemon("A"), blast, foe), (1, "Blast does 60 more for each Adventure card in your discard pile. This takes 3."))
        prize = ("D", "Outburst", 60, "×", "This attack does 60 damage for each Prize card your opponent has taken.")
        self.assertEqual(meta.knockout(pokemon("B"), prize, foe)[0], 2)  # by the fourth Prize card it is too late
        flips = ("C", "Combo", 100, "+", "Flip a coin until you get tails. This attack does 50 more damage for each heads.")
        self.assertEqual(meta.knockout(pokemon("C"), flips, foe), (2, None))
        anchor = ("P", "Anchor", 30, "+", "If you have 4 or more Pokémon in your discard pile, this attack does 170 more damage.")
        self.assertEqual(meta.knockout(pokemon("D"), anchor, foe)[0], 1)

    def test_reads_attacks(self):
        _, attacks = meta.moves(self.CARDS[1][4])
        self.assertEqual([a[:4] for a in attacks], [("C", "Jet Headbutt", 70, ""), ("RP", "Phantom Dive", 200, "")])

    def test_wall_stops_ex_attacks_but_not_counters(self):
        out = self.how("wall", "ghost")
        self.assertIn("Takes no damage from the attacks of Ghost ex", out["help"][0]["text"])
        self.assertIn("damage counters aren't attack damage", out["risk"][0]["text"])
        self.assertNotIn("Phantom Dive knocks out", out["risk"][0]["text"])
        self.assertEqual([i["card"] for i in out["ideas"]], ["Battle Cage"])

    def test_some_attacks_ignore_weakness(self):
        def pokemon(name, type_, weak, *attacks, text=""):
            return dict(name=name, type=type_, weak=weak, resists=None, hp=190, text=text, attacks=list(attacks))
        cosmic = ("F", "Cosmic Beam", 70, "", "If you don't have Lunatone on your Bench, this attack does nothing. This attack's damage isn't affected by Weakness or Resistance.")
        nebula = ("CCC", "Nebula Beam", 210, "", "This attack's damage isn't affected by Weakness or Resistance, or by any effects on your opponent's Active Pokémon.")
        jab = ("F", "Aura Jab", 130, "", "")
        counters = ("P", None, 0, "", "Powerful Hand Place 2 damage counters on your opponent's Active Pokémon for each card in your hand.")
        target = pokemon("Target", "Darkness", "Fighting")
        self.assertEqual(meta.doubles(pokemon("Solrock", "Fighting", "Grass", cosmic, jab), target), [jab])
        self.assertFalse(meta.uses_weakness(counters))
        wall = pokemon("Wall", "Grass", "Fighting", text=meta.WALL)
        attacker = pokemon("Big ex", "Fighting", "Grass", jab, nebula)
        self.assertEqual(meta.doubles(attacker, wall), [])
        self.assertEqual([meta.damage(attacker, a, wall) for a in (jab, nebula)], [0, 210])

    def test_weakness_doubles_damage(self):
        text = self.how("torch", "wall")["help"][0]["text"]
        self.assertIn("Wall is weak to Fire", text)
        self.assertIn("Burn knocks out Wall in one hit", text)  # 80 doubled against 150 HP


class Margin(unittest.TestCase):
    def test_shrinks_with_more_matches(self):
        self.assertAlmostEqual(meta.margin(0.5, 100), 0.098, places=3)
        self.assertGreater(meta.margin(1.0, 20), 0)


if __name__ == "__main__":
    unittest.main()
