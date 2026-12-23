"""scripts/house3d-media.py: which files make a set, where it goes and what is sent."""

import importlib.util
import json
import tempfile
import unittest
from email.parser import BytesParser
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "scripts/house3d-media.py"
spec = importlib.util.spec_from_file_location("house3d_media", SCRIPT)
media = importlib.util.module_from_spec(spec)
spec.loader.exec_module(media)

GEO = {
    "model": "hash",
    "states": ["day"],
    "parts": {"house": {"baked": True}, "glass-house": {"baked": False}},
}
LIGHT = ["house-day-open.ktx2", "house-day.ktx2"]


class SetTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)
        (self.dir / "geo.json").write_text(json.dumps(GEO))
        (self.dir / "geo.bin").write_bytes(b"\0\1")
        for name in LIGHT:
            (self.dir / name).write_bytes(b"\xabKTX 20")

    def test_a_whole_set_and_nothing_else_in_the_folder(self):
        (self.dir / "notes.txt").write_text("x")
        names = [f.name for f in media.set_files(self.dir)]
        self.assertEqual(names, ["geo.json", "geo.bin", *LIGHT])
        (self.dir / "house-day-open.ktx2").unlink()
        with self.assertRaisesRegex(SystemExit, "house-day-open.ktx2"):
            media.set_files(self.dir)

    def test_another_set_gets_another_folder(self):
        first = media.media_dir(media.set_files(self.dir))
        self.assertRegex(first, r"^house3d/[0-9a-f]{12}$")
        self.assertEqual(first, media.media_dir(media.set_files(self.dir)))
        (self.dir / "house-day.ktx2").write_bytes(b"other")
        self.assertNotEqual(first, media.media_dir(media.set_files(self.dir)))

    def test_a_set_takes_the_place_of_its_own_seasons_alone(self):
        def made(name, **geo):
            (self.dir / name).write_text(json.dumps({"model": "m", "name": name, **geo}))
            return [self.dir / name], {"dir": media.media_dir([self.dir / name]), "model": "m"}

        files, first = made("w")
        winter = media.with_set({}, files)
        self.assertEqual(winter, first)
        files, summer = made("s", season="summer")
        both = media.with_set(winter, files)
        self.assertEqual(both, {**first, "seasons": {"summer": summer}})
        files, summer = made("s2", season="summer")
        self.assertEqual(media.with_set(both, files), {**first, "seasons": {"summer": summer}})
        files, second = made("w2", season="winter")
        self.assertEqual(media.with_set(both, files), {**second, "seasons": both["seasons"]})
        files, autumn = made("a", season="autumn")
        self.assertEqual(media.with_set({}, files), {"seasons": {"autumn": autumn}})
        # one with a layer stands beside its season's plain one, whichever came first
        files, both_layers = made("sl", season="summer", holds=["surroundings", "future"])
        full = media.with_set(both, files)
        self.assertEqual(full, {**both, "with": {"summer+future+surroundings": both_layers}})
        files, future = made("wf", holds=["future"])
        self.assertEqual(media.with_set({}, files), {"with": {"winter+future": future}})
        full = media.with_set(full, files)
        self.assertEqual(list(full["with"]), ["summer+future+surroundings", "winter+future"])
        files, first = made("w")
        self.assertEqual(
            media.with_set(media.with_set({}, made("wf", holds=["future"])[0]), files),
            {**first, "with": {"winter+future": future}},
        )
        with self.assertRaisesRegex(SystemExit, "the moon"):
            media.with_set({}, made("x", holds=["the moon"])[0])
        with self.assertRaisesRegex(SystemExit, "monsoon"):
            media.with_set({}, made("x", season="monsoon")[0])

    def test_a_file_goes_up_as_an_image_byte_for_byte(self):
        data = bytes(range(256))
        body, kind = media.form("media-source://x", "geo.bin.png", data)
        parsed = BytesParser().parsebytes(b"Content-Type: " + kind.encode() + b"\r\n\r\n" + body)
        target, file = parsed.get_payload()
        self.assertEqual(target.get_payload(), "media-source://x")
        self.assertEqual(file.get_filename(), "geo.bin.png")
        self.assertEqual(file.get_content_type(), "image/png")
        self.assertIn(b"\r\n\r\n" + data + b"\r\n--", body)


if __name__ == "__main__":
    unittest.main()
