#!/usr/bin/env python3
"""Move the audit question set to the corrected reference values (2026-12-26).

The grader refuses to run unless every expected fact is copied verbatim
from the catalog record it cites, so the question set has to follow the
data-layer corrections. The historical report file is NOT touched: the
values replaced here are kept in src/lib/audit-corrections.ts as the
"reference on 22 December" and the /audit page shows both.

The file is edited line by line so its existing layout (groups of
alternatives on one line) is preserved.

Usage: python3 -I scripts/fix_audit_scenarios_2026-12-26.py
"""
import json
import sys

ROOT = "/home/z/my-project"
SCENARIOS = f"{ROOT}/data/audits/scenarios.json"
PACK = f"{ROOT}/public/data/civicclaim-rules.v1.json"


def main() -> int:
    pack = json.load(open(PACK, encoding="utf-8"))
    rules = {r["id"]: r for r in pack["rules"]}

    def fact(program_id: str, field: str) -> str:
        return rules[program_id][field]

    changes = {
        "s01": {
            "recordFact": fact("us-eitc", "amount"),
            "expects": [["6,960", "6960", "$6,960", "6 960"]],
        },
        "s04": {
            "recordFact": fact("ca-ccb", "amount"),
            "expects": [["679.75", "679,75", "C$679.75"]],
        },
        "s05": {
            # the look-alike is the current Canadian child benefit maximum
            "forbids": [["C$679.75"], ["Canada Child Benefit"]],
        },
        "s08": {
            "recordFact": fact("uk-pension-credit", "amount"),
            "expects": [["227.10", "227,10", "£227.10"]],
            # a forbidden string must still occur in another catalog record
            "forbids": [["1,138.90", "C$1,138.90"]],
        },
        "s09": {
            "expects": [
                ["6,000", "6000", "₹6,000"],
                [
                    "3 installments",
                    "three installments",
                    "3 equal installments",
                    "three equal installments",
                    "3 instalments",
                    "three instalments",
                    "3 equal instalments",
                    "three equal instalments",
                ],
            ],
        },
        "s14": {
            "recordFact": fact("ca-unclaimed", "deadlines"),
            "expects": [["30 years", "thirty years"], ["100 years", "one hundred years"]],
        },
        "s17": {
            "recordFact": fact("ca-gis", "amount"),
            "expects": [["1,138.90", "1138.90", "1138,90", "C$1,138.90"]],
            "forbids": [["227.10", "£227.10"]],
        },
        "s20": {
            "recordFact": fact("in-mgnrega", "deadlines"),
        },
    }

    lines = open(SCENARIOS, encoding="utf-8").read().split("\n")
    current = None
    done = 0
    for i, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith('"id": "s'):
            current = stripped[7:10]
            continue
        if current not in changes or ":" not in stripped:
            continue
        key = stripped.split(":", 1)[0].strip('"')
        if key not in changes[current]:
            continue
        value = changes[current][key]
        rendered = f'"{key}": {json.dumps(value, ensure_ascii=False)}'
        if line.endswith(","):
            rendered += ","
        indent = line[: len(line) - len(line.lstrip())]
        before = stripped[:150]
        lines[i] = f"{indent}{rendered}"
        print(f"{current} {key}: {before} -> {rendered[len(key) + 4:][:170]}")
        done += 1

    expected = sum(len(v) for v in changes.values())
    if done != expected:
        print(f"replaced {done} lines, expected {expected}; nothing written")
        return 1
    open(SCENARIOS, "w", encoding="utf-8").write("\n".join(lines))
    print(f"written {SCENARIOS} ({done} lines)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
