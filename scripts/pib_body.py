#!/usr/bin/env python3
"""Print the body of a saved PIB press release page.

Usage: python3 -I scripts/pib_body.py <file.html> [max_chars]
Read-only helper for verification notes.
"""
import html
import re
import sys


def body(path: str) -> str | None:
    raw = open(path, "rb").read().decode("utf-8", "replace")
    raw = re.sub(r"(?is)<(script|style|noscript)\b.*?</\1>", " ", raw)
    t = re.sub(r"(?s)<[^>]+>", " ", raw)
    t = html.unescape(t)
    t = re.sub(r"\s+", " ", t)
    i = t.find("Posted On:")
    if i < 0:
        return None
    j = t.find("RC/", i)
    return t[max(0, i - 260): (j if j > 0 else len(t)) + 40]


def main() -> int:
    path = sys.argv[1]
    limit = int(sys.argv[2]) if len(sys.argv) > 2 else 3000
    b = body(path)
    print("NO BODY FOUND" if b is None else b[:limit])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
