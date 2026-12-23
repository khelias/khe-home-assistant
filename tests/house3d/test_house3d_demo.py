"""Tests of scripts/house3d-build.py --demo: the HA dashboard demo of the made-up demo house.

Run from the repo root: python3 -I -m unittest discover -s tests/house3d -v
"""
import gzip
import importlib.util, json, os, re, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import house3d_cli

# the engine's made-up demo house, which demo/model.json is built from
DEMO_HOUSE = house3d_cli.FIXTURES / "fixture-demo.md"
SRC = ROOT / "house3d"
BUILD = ROOT / "scripts/house3d-build.py"
DEMO = ROOT / "demo"

_bspec = importlib.util.spec_from_file_location("house3d_build", BUILD)
hb = importlib.util.module_from_spec(_bspec)
_bspec.loader.exec_module(hb)


def run(*args, env=None):
    return subprocess.run([sys.executable, "-I", str(BUILD), *map(str, args)], capture_output=True, text=True, env=env)

class Demo(unittest.TestCase):
    DEMO_FILES = ("index.html", "demo.js", "house3d-card.js", "house3d.js", "model.json")
    DATA_FILES = (
        "dashboard.json",
        "states.json",
        "series.json",
        "dashboard.en.json",
        "states.en.json",
        "series.en.json",
        "model.en.json",
        "scenarios.json",
        "scenarios.en.json",
    )

    def build(self, tmp, env=None):
        r = run("--demo", tmp, env=env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return Path(tmp)

    def test_demo_writes_the_card_engine_and_model(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = self.build(tmp)
            for name in self.DEMO_FILES:
                self.assertTrue((out / name).is_file(), name)
            self.assertTrue((out / "assets" / "basis").is_dir())
            self.assertFalse((out / "build.json").exists())
            self.assertTrue((out / "parts").is_dir())
            for part in hb.CARDS_PARTS.glob("*.js"):
                self.assertEqual((out / "parts" / part.name).read_bytes(), part.read_bytes(), part.name)
            model = json.loads((out / "model.json").read_text(encoding="utf-8"))
            # the committed demo/model.json is the demo house's card model as the engine builds it
            self.assertEqual(model, house3d_cli.card_model(DEMO_HOUSE))
            self.assertIn("devices", model)
            self.assertIn("car", model)
            self.assertIn("surroundings", model)
            self.assertIn("walls", model)
            self.assertNotIn("showcase", model)
            self.assertNotIn("room_names", model)

    def test_demo_needs_no_node_and_no_packages(self):
        # khe-sites builds the demo in a bare checkout with python3 alone
        with tempfile.TemporaryDirectory() as tmp:
            self.build(tmp, env={**os.environ, "PATH": "/nonexistent", "HOUSE3D_NODE": "/nonexistent"})

    def test_scan_allows_the_devices_key_in_the_engine_module_alone(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = self.build(tmp)
            args = hb.engine_allowed(["--count", "model.md", str(out), str(DEMO)])
            engine = str(out / "house3d.js")
            self.assertEqual(
                args,
                ["--count", "--allow-devices-key", engine, "model.md", str(out), str(DEMO)],
            )

    def test_demo_writes_the_dashboard_states_and_series(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = self.build(tmp)
            data = {n: json.loads((out / n).read_text(encoding="utf-8")) for n in self.DATA_FILES}
            for lang in ("", ".en"):
                views = data[f"dashboard{lang}.json"]["views"]
                self.assertEqual((views[0]["path"], views[-1]["path"]), ("maja", "maja-3d"))
                self.assertIn("states", data[f"states{lang}.json"])
                self.assertTrue(data[f"series{lang}.json"])
            self.assertIn("walls", data["model.en.json"])
            self.assertFalse((out / "dashboard.js").exists())

    def test_demo_carries_the_card_and_demo_versions(self):
        version = hb.card_version()
        cards = hb.cards_version()
        demo = hb.demo_version(f"{version}/{cards}")
        self.assertEqual(
            demo, hb.demo_version(f"{version}/{cards}", data=hb.demo_data(hb.demo_model()))
        )
        self.assertRegex(demo, r"^[0-9a-f]{10}$")
        with tempfile.TemporaryDirectory() as tmp:
            out = self.build(tmp)
            self.assertIn(f"house3d-card.js?v={version}", (out / "demo.js").read_text(encoding="utf-8"))
            self.assertIn(version, (out / "house3d-card.js").read_text(encoding="utf-8"))
            self.assertIn(f"khe-cards.js?v={cards}", (out / "demo.js").read_text(encoding="utf-8"))
            self.assertEqual((out / "khe-cards.js").read_bytes(), hb.CARDS.read_bytes())
            for name in ("index.html", "demo.js"):
                self.assertIn(f"?v={demo}", (out / name).read_text(encoding="utf-8"), name)

    def test_demo_copies_every_demo_file_without_placeholders(self):
        names = [f.name for f in hb.demo_files()]
        self.assertIn("index.html", names)
        self.assertIn("demo.js", names)
        with tempfile.TemporaryDirectory() as tmp:
            out = self.build(tmp)
            for name in names:
                text = (out / name).read_text(encoding="utf-8")
                self.assertNotIn("__HOUSE3D_VERSION__", text, name)
                self.assertNotIn("__DEMO_VERSION__", text, name)
                self.assertNotIn("__KHE_CARDS_VERSION__", text, name)
            self.assertFalse(any(p.name.startswith(".") for p in out.iterdir()))

    def test_every_demo_camera_has_its_pictures(self):
        cams = [d["entity"].removeprefix("camera.") for d in hb.demo_model()["devices"] if d["type"] == "camera"]
        self.assertTrue(cams)
        want = sorted(f"{c}-{s}-{t}.webp" for c in cams for s in ("summer", "winter") for t in ("day", "night"))
        self.assertEqual([f.name for f in hb.demo_stills()], want)
        with tempfile.TemporaryDirectory() as tmp:
            out = self.build(tmp)
            self.assertEqual(sorted(f.name for f in (out / "stills").iterdir()), want)

    def test_the_baked_sets_are_the_demo_models_and_go_out_whole(self):
        model = hb.demo_model()
        # worked out without Node, it is the engine's own hash of the demo house
        self.assertEqual(hb.model_hash(model), house3d_cli.card_model_hash(DEMO_HOUSE))
        baked, sets = hb.baked_config(model), hb.demo_baked()
        entries = {"winter": baked, **baked.get("seasons", {})}
        self.assertEqual(set(entries), set(sets))
        # whole sets and nothing else lie in the repo
        for season, files in sets.items():
            self.assertEqual({f.name for f in (DEMO / "baked" / season).iterdir()}, {f.name for f in files})
        with tempfile.TemporaryDirectory() as tmp:
            out, lits = self.build(tmp), []
            for season, entry in entries.items():
                self.assertEqual(entry["model"], hb.model_hash(model))
                # in a folder named by the set's hash, with the geometry packed beside it
                lit = out / entry["url"].removesuffix("/{file}")
                lits.append(lit.name)
                self.assertEqual({f.name for f in lit.iterdir()}, {f.name for f in sets[season]} | {"geo.bin.gz"})
                self.assertEqual(json.loads((lit / "geo.json").read_text()).get("season", "winter"), season)
                packed = (lit / "geo.bin.gz").read_bytes()
                self.assertEqual(gzip.decompress(packed), (lit / "geo.bin").read_bytes())
            self.assertEqual(sorted(f.name for f in (out / "baked").iterdir()), sorted(lits))
            # the page and the 3D view both take them, in both languages
            for name in ("dashboard.json", "dashboard.en.json"):
                views = json.loads((out / name).read_text(encoding="utf-8"))["views"]
                self.assertEqual(views[0]["cards"][0]["house"]["baked"], baked)
                self.assertEqual(views[-1]["cards"][0]["baked"], baked)

    def test_a_set_of_another_model_or_season_stops_the_build_and_a_new_one_gets_a_new_address(self):
        model = hb.demo_model()
        with self.assertRaises(SystemExit):
            hb.baked_config({**model, "ceiling": 9})
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / "demo"
            shutil.copytree(DEMO, copy)
            (copy / "baked/winter/geo.bin").write_bytes(b"new")
            self.assertNotEqual(hb.baked_config(model, copy)["url"], hb.baked_config(model)["url"])
            shutil.rmtree(copy / "baked/summer", ignore_errors=True)
            shutil.copytree(copy / "baked/winter", copy / "baked/summer")
            with self.assertRaisesRegex(SystemExit, "baked/summer"):
                hb.baked_config(model, copy)
            head = copy / "baked/summer/geo.json"
            head.write_text(json.dumps({**json.loads(head.read_text()), "season": "summer"}))
            self.assertIn("summer", hb.baked_config(model, copy)["seasons"])

    def test_demo_version_follows_the_demo_files_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / "demo"
            shutil.copytree(DEMO, copy)
            base = hb.demo_version("18", copy)
            self.assertEqual(base, hb.demo_version("18", DEMO))
            (copy / ".DS_Store").write_bytes(b"\0\1")
            (copy / "notes.txt").write_text("not shipped", encoding="utf-8")
            self.assertEqual(hb.demo_version("18", copy), base)
            self.assertNotEqual(hb.demo_version("19", copy), base)
            for f in (copy / "demo.js", hb.demo_stills(copy)[0]):
                before = hb.demo_version("18", copy)
                f.write_bytes(f.read_bytes() + b"\n")
                self.assertNotEqual(hb.demo_version("18", copy), before, f.name)

    def test_demo_ignores_house3d_model(self):
        with tempfile.TemporaryDirectory() as tmp:
            other = Path(tmp) / "other-model.md"
            text = DEMO_HOUSE.read_text(encoding="utf-8").replace("Testauto", "Muuauto")
            other.write_text(text, encoding="utf-8")
            plain = self.build(Path(tmp) / "plain")
            planted = self.build(Path(tmp) / "planted", env={**os.environ, "HOUSE3D_MODEL": str(other)})
            for f in sorted(p for p in plain.rglob("*") if p.is_file()):
                self.assertEqual(f.read_bytes(), (planted / f.relative_to(plain)).read_bytes(), f.name)

    def test_demo_takes_no_model_argument(self):
        with tempfile.TemporaryDirectory() as tmp:
            r = run("--demo", DEMO_HOUSE, tmp)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
