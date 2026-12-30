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
        self.assertEqual((top[1]["out"], top[1]["in"]), ([[40, "A"]], [[40, "B"]]))
        self.assertEqual(top[0]["best"]["placing"], 1)


class Margin(unittest.TestCase):
    def test_shrinks_with_more_matches(self):
        self.assertAlmostEqual(meta.margin(0.5, 100), 0.098, places=3)
        self.assertGreater(meta.margin(1.0, 20), 0)


if __name__ == "__main__":
    unittest.main()
