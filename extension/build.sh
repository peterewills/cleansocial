#!/bin/sh
# Copy the shared filter into the extension, fill in the block lists, and package it.
cd "$(dirname "$0")" || exit 1
python3 - <<'PY' &&
import json, pathlib
src = pathlib.Path("../CleanSocial")
lists = {f.stem.removeprefix("blocked-"): f.read_text() for f in src.glob("blocked-*.txt")}
(pathlib.Path("filter.js")).write_text((src / "filter.js").read_text().replace("/*LISTS*/{}", json.dumps(lists), 1))
PY
  rm -f ../build/cleansocial.zip && mkdir -p ../build &&
  zip -q ../build/cleansocial.zip manifest.json filter.js && echo "built extension/ and build/cleansocial.zip"
