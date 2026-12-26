#!/usr/bin/env python3
"""Extract plain text from a saved official page and print lines matching terms.

Usage: python3 -I scripts/page_text_grep.py <file.html> <max_chars> <term> [<term> ...]
Read-only helper: it never changes the saved page.
"""
import html
import re
import sys


def main() -> int:
    path, max_chars, *terms = sys.argv[1:]
    raw = open(path, "rb").read().decode("utf-8", "replace")
    raw = re.sub(r"(?is)<(script|style|noscript)\b.*?</\1>", " ", raw)
    text = re.sub(r"(?s)<[^>]+>", " ", raw)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    print("chars:", len(text))
    print("HEAD:", text[:400])
    low = text.lower()
    shown = []
    for term in terms:
        start = 0
        hits = 0
        while hits < 3:
            i = low.find(term.lower(), start)
            if i < 0:
                break
            a, b = max(0, i - int(max_chars) // 2), min(len(text), i + int(max_chars) // 2)
            if not any(a >= x and b <= y for x, y in shown):
                shown.append((a, b))
                print(f"\n[{term}] ...{text[a:b]}...")
            start = i + len(term)
            hits += 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
