#!/usr/bin/env python3
"""Copy the static site into an output directory and stamp HTML asset URLs.

Asset references in HTML are rewritten to `/<name>?v=<hash>`, where <hash> is
the first 10 hex characters of the asset's SHA-256. Already-stamped HTML is
re-stamped on every run, so the output always matches the current assets.
"""

import argparse
import hashlib
import re
import shutil
from pathlib import Path

VERSIONED_SUFFIXES = (".css", ".js", ".svg", ".png", ".ico", ".webp", ".woff2")


def asset_stamps(site_dir):
    stamps = {}
    for path in site_dir.rglob("*"):
        if not path.is_file():
            continue
        name = path.relative_to(site_dir).as_posix()
        if not name.endswith(VERSIONED_SUFFIXES):
            continue
        stamps[name] = hashlib.sha256(path.read_bytes()).hexdigest()[:10]
    return stamps


def stamp_html(text, stamps):
    for name, version in stamps.items():
        pattern = re.compile(r'(["\'])/' + re.escape(name) + r'(?:\?v=[^"\']*)?(["\'])')
        replacement = rf"\g<1>/{name}?v={version}\g<2>"
        text = pattern.sub(replacement, text)
    return text


def main():
    parser = argparse.ArgumentParser(description="Stamp static assets with content hashes.")
    parser.add_argument("src", type=Path, help="source site directory")
    parser.add_argument("out", type=Path, help="output directory")
    args = parser.parse_args()

    if args.out.exists():
        shutil.rmtree(args.out)
    shutil.copytree(args.src, args.out)

    stamps = asset_stamps(args.out)
    for html in args.out.rglob("*.html"):
        original = html.read_text(encoding="utf-8")
        stamped = stamp_html(original, stamps)
        if stamped != original:
            html.write_text(stamped, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
