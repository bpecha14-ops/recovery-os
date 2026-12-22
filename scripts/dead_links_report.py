#!/usr/bin/env python3
"""Before/after table for the source links replaced on 2026-12-22.

Joins two source-health snapshots (before and after the fix) on record id,
keeps the records whose URL changed, checks that every old URL was a 404
before and that every new URL is live after, and prints a Markdown table.

    python3 -I scripts/dead_links_report.py before.json after.json [out.md]
"""
import collections
import json
import sys

LIVE = ("ok", "redirect")


def load(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def main():
    before_doc, after_doc = load(sys.argv[1]), load(sys.argv[2])
    before = {e["id"]: e for e in before_doc["entries"]}
    after = {e["id"]: e for e in after_doc["entries"]}
    changed = [i for i in before if i in after and before[i]["url"] != after[i]["url"]]
    # World Library (registry-source) rows first, in snapshot order otherwise
    changed.sort(key=lambda i: (before[i]["kind"] != "registry-source", list(before).index(i)))
    gone = [i for i in before if i not in after]
    new = [i for i in after if i not in before]

    problems = []
    for i in changed:
        if before[i]["status"] != "not-found" or before[i].get("httpStatus") != 404:
            problems.append(f"{i}: old URL was not a 404 before the fix ({before[i]['status']}, {before[i].get('httpStatus')})")
        if after[i]["status"] not in LIVE:
            problems.append(f"{i}: new URL is not live after the fix ({after[i]['status']})")
    still_dead = [e["id"] for e in after_doc["entries"] if e["status"] == "not-found"]
    if gone or new or still_dead:
        problems.append(f"ids only before: {gone}; ids only after: {new}; still not-found: {still_dead}")

    by_old = collections.OrderedDict()
    for i in changed:
        by_old.setdefault(before[i]["url"], []).append(i)

    lines = []
    add = lines.append
    sb, sa = before_doc["summary"], after_doc["summary"]
    add(f"Source-health snapshots: before {before_doc.get('generatedAt')} ({before_doc.get('runEnvironment')}), "
        f"after {after_doc.get('generatedAt')} ({after_doc.get('runEnvironment')})")
    add(f"Records {len(before)} -> {len(after)} | unique URLs {len({e['url'] for e in before_doc['entries']})} -> "
        f"{len({e['url'] for e in after_doc['entries']})}")
    for key, label in (("total", "records"), ("ok", "ok"), ("redirect", "redirect"), ("botBlocked", "bot-blocked"),
                       ("notFound", "not-found"), ("unreachable", "unreachable")):
        add(f"- {label}: {sb.get(key)} -> {sa.get(key)}")
    add("")
    add(f"Links replaced: {len(by_old)} old URLs, {len(changed)} records, "
        f"{len({after[i]['url'] for i in changed})} new URLs")
    add("")
    add("| # | Старый URL (404) | Новый URL | Записи | Статус US-раннера после правки |")
    add("|---|---|---|---|---|")
    for number, (old_url, ids) in enumerate(by_old.items(), 1):
        news = collections.OrderedDict()
        for i in ids:
            news.setdefault(after[i]["url"], []).append(i)
        statuses = ", ".join(f"{after[i]['status']} {after[i].get('httpStatus')}" for i in ids)
        new_cell = "<br>".join(news) if len(news) > 1 else next(iter(news))
        id_cell = "<br>".join(f"`{i}`" for i in ids)
        add(f"| {number} | {old_url} | {new_cell} | {id_cell} | {statuses} |")
    if problems:
        add("")
        add("PROBLEMS:")
        for problem in problems:
            add(f"- {problem}")
        text = "\n".join(lines)
        print(text)
        sys.exit("checks failed - nothing written")
    text = "\n".join(lines)
    print(text)
    if len(sys.argv) > 3:
        with open(sys.argv[3], "w", encoding="utf-8") as fh:
            fh.write("# CivicClaim v2: 17 dead source links, before and after (2026-12-22)\n\n" + text + "\n")


if __name__ == "__main__":
    main()
