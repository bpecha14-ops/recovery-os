#!/usr/bin/env python3
"""Print how a source-health snapshot sees the given URLs.

Each argument is a URL or its prefix; every record whose url starts with it is
listed with status, HTTP code and id, followed by one tally line.

    python3 -I scripts/snapshot_lookup.py data/source-health.json <url-or-prefix> [...]
"""
import collections
import json
import sys


def main():
    with open(sys.argv[1], encoding="utf-8") as fh:
        snap = json.load(fh)
    entries = snap["entries"]
    tally = collections.Counter()
    for prefix in sys.argv[2:]:
        hits = [e for e in entries if e["url"].startswith(prefix)]
        if not hits:
            print(f"{prefix} | NO RECORD IN SNAPSHOT")
            continue
        for e in hits:
            tally[e["status"]] += 1
            print(f"{e['url']} | {e['status']} | HTTP {e.get('httpStatus')} | {e['kind']} | {e['id']} | "
                  f"{e.get('title', '')[:60]}")
    print(f"TALLY: records {sum(tally.values())} | " + " | ".join(f"{s} {tally[s]}" for s in
          ("ok", "redirect", "bot-blocked", "not-found", "client-error", "server-error", "unreachable") if tally[s]))


if __name__ == "__main__":
    main()
