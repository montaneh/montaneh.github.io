#!/usr/bin/env python3
"""Stage the verified Daily snapshot and the compiled homepage for Pages."""

import argparse
import hashlib
import json
import re
from pathlib import Path, PurePosixPath
from shutil import copyfile

from stage_home import stage_home


MANIFEST = "daily/build-manifest.json"
VERIFICATION = "daily/google240cbe3e1e189475.html"


def read_manifest(root):
    manifest = json.loads((root / MANIFEST).read_text(encoding="utf-8"))
    if manifest["version"] != 1 or not isinstance(manifest["files"], dict):
        raise ValueError("Unsupported Daily manifest.")
    for name, digest in manifest["files"].items():
        path = PurePosixPath(name)
        if (
            path.parts[:1] != ("daily",) or len(path.parts) < 2
            or name != path.as_posix() or ".." in path.parts
            or name in (MANIFEST, VERIFICATION)
            or not re.fullmatch(r"[a-f0-9]{40}", digest)
        ):
            raise ValueError(f"Invalid generated asset: {name}")
    return manifest["files"]


def git_blob(path):
    payload = path.read_bytes()
    return hashlib.sha1(f"blob {len(payload)}\0".encode() + payload).hexdigest()


def overlay(current, generated, output):
    previous = read_manifest(current)
    incoming = read_manifest(generated)
    # The browser reads these files from the same snapshot as the issue HTML.
    required = {
        "daily/language.js", "daily/language.css", "daily/app.js", "daily/archive.js",
        "daily/data/en/common.json", "daily/data/en/topics.json",
    }
    issues = {PurePosixPath(name).stem for name in incoming
              if re.fullmatch(r"daily/data/issues/\d{4}-\d{2}-\d{2}\.js", name)}
    required.update(f"daily/data/en/{day}.json" for day in issues)
    if not issues or not required.issubset(incoming):
        raise ValueError(f"Incomplete bilingual Daily snapshot: {sorted(required - incoming.keys())}")

    for name, expected in incoming.items():
        if git_blob(generated / name) != expected:
            raise ValueError(f"Generated file does not match its manifest: {name}")

    for name in previous.keys() - incoming.keys():
        (output / name).unlink(missing_ok=True)
    for name in (*incoming, MANIFEST, VERIFICATION):
        source = current if name == VERIFICATION else generated
        destination = output / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        copyfile(source / name, destination)

    for name in ("robots.txt", VERIFICATION):
        if (current / name).read_bytes() != (output / name).read_bytes():
            raise ValueError(f"Existing site verification asset was changed: {name}")
    if not (output / "index.html").is_file():
        raise ValueError("The existing Pages root is missing its index.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("current", type=Path)
    parser.add_argument("generated", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    overlay(args.current, args.generated, args.output)
    stage_home(args.current, args.output)


if __name__ == "__main__":
    main()
