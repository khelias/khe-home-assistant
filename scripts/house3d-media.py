#!/usr/bin/env python3
"""Put a baked set of the 3D house (khe-house3d scripts/house3d-bake-light.sh) into Home Assistant.

Usage:  python3 scripts/house3d-media.py SETDIR        then scripts/ha-dashboard.py
Needs:  the HA long-lived token of an admin in ~/.config/khe/ha-token.

The set holds the real house, so it goes into HA's media folder, which answers a signed-in user
only, never into www/ (ADR-022). HA takes and serves a media file only as an image, so each file goes
up under its name with .png after it. The folder is house3d/<hash of the set>: a new set lies beside
the old one, which the dashboard keeps showing until ha-dashboard.py runs, and which is then removed
by hand in HA's media browser. ~/.config/khe/house3d-baked.json, written once every file is up, tells
ha-dashboard.py the folder and the model of each set; a set takes the place of the one of its own
season and layers (Tulevik, the neighbours) alone.
"""

import json
import sys
import urllib.request
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from house3d_set import by_look, looks_of, made_for, set_files, set_hash

HA = "http://192.168.0.11:8123"
CONFIG = Path("~/.config/khe").expanduser()


def media_dir(files):
    """The set's folder in HA's media: the same files give the same one."""
    return f"house3d/{set_hash(files)[:12]}"


def form(target, name, data):
    """The multipart body HA's upload takes, and its content type."""
    mark = uuid.uuid4().hex
    head = (
        f'--{mark}\r\nContent-Disposition: form-data; name="media_content_id"\r\n\r\n{target}\r\n'
        f'--{mark}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\n'
        "Content-Type: image/png\r\n\r\n"
    )
    body = head.encode() + data + f"\r\n--{mark}--\r\n".encode()
    return body, f"multipart/form-data; boundary={mark}"


def upload(files, folder, token):
    target = f"media-source://media_source/local/{folder}"
    for f in files:
        body, kind = form(target, f"{f.name}.png", f.read_bytes())
        headers = {"Authorization": f"Bearer {token}", "Content-Type": kind}
        url = f"{HA}/api/media_source/local_source/upload"
        with urllib.request.urlopen(urllib.request.Request(url, body, headers), timeout=60) as r:
            json.load(r)
        print(f"house3d-media: {f.name}")


def with_set(baked, files):
    """house3d-baked.json with this set as its look's."""
    look, model = made_for(files)
    return by_look({**looks_of(baked), look: {"dir": media_dir(files), "model": model}})


def main(args):
    if len(args) != 1:
        sys.exit(__doc__)
    files = set_files(args[0])
    folder = media_dir(files)
    made_for(files)  # no look it knows: nothing goes up
    upload(files, folder, (CONFIG / "ha-token").read_text().strip())
    # read after the upload: another's may have ended meanwhile
    known = CONFIG / "house3d-baked.json"
    baked = with_set(json.loads(known.read_text()) if known.is_file() else {}, files)
    known.write_text(json.dumps(baked) + "\n")
    print(f"house3d-media: {len(files)} files in {folder}; now run scripts/ha-dashboard.py")


if __name__ == "__main__":
    main(sys.argv[1:])
