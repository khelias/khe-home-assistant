#!/usr/bin/env python3
"""Put a baked set of the 3D house (khe-house3d scripts/house3d-bake-light.sh) into Home Assistant.

Usage:  python3 scripts/house3d-media.py SETDIR        then scripts/ha-dashboard.py
Needs:  the HA long-lived token of an admin in ~/.config/khe/ha-token.

The set holds the real house, so it goes into HA's media folder, which answers a signed-in user
only, never into www/ (ADR-022). HA takes and serves a media file only as an image, so each file goes
up under its name with .png after it. The folder is house3d/<hash of the set>: a new set lies beside
the old one, which the dashboard keeps showing until ha-dashboard.py runs, and which is then removed
by hand in HA's media browser. ~/.config/khe/house3d-baked.json, written once every file is up, tells
ha-dashboard.py the folder and the model the set was made from.
"""

import hashlib
import json
import sys
import urllib.request
import uuid
from pathlib import Path

HA = "http://192.168.0.11:8123"
CONFIG = Path("~/.config/khe").expanduser()


def set_files(folder):
    """The set's files, geo.json first, or an exit when the folder is not a whole set."""
    folder = Path(folder)
    head = folder / "geo.json"
    if not head.is_file():
        sys.exit(f"house3d-media: no geo.json in {folder}")
    geo = json.loads(head.read_text())
    lit = [name for name, part in geo["parts"].items() if part["baked"]]
    names = [f"{part}-{state}.ktx2" for part in lit for state in geo["states"]]
    names += [f"house-{state}-open.ktx2" for state in geo["states"]]
    files = [head, folder / "geo.bin", *(folder / name for name in sorted(names))]
    missing = [f.name for f in files if not f.is_file()]
    if missing:
        sys.exit(f"house3d-media: {folder} is not a whole set, without {', '.join(missing)}")
    return files


def media_dir(files):
    """The set's folder in HA's media: the same files give the same one."""
    h = hashlib.sha256()
    for f in files:
        h.update(f.name.encode() + b"\0" + hashlib.sha256(f.read_bytes()).digest())
    return f"house3d/{h.hexdigest()[:12]}"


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


def main(args):
    if len(args) != 1:
        sys.exit(__doc__)
    files = set_files(args[0])
    folder = media_dir(files)
    model = json.loads(files[0].read_text())["model"]
    upload(files, folder, (CONFIG / "ha-token").read_text().strip())
    (CONFIG / "house3d-baked.json").write_text(json.dumps({"dir": folder, "model": model}) + "\n")
    print(f"house3d-media: {len(files)} files in {folder}; now run scripts/ha-dashboard.py")


if __name__ == "__main__":
    main(sys.argv[1:])
