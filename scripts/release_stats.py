#!/usr/bin/env python3
"""Release stats for CivicClaim v2.

Compares the current source-health snapshot (data/source-health.json) with a
baseline snapshot (a file path, or the committed HKG sandbox copy at 96a6e78
by default; the runEnvironment of each is printed), lists every not-found
URL, and prints the numbers of the cross-model benefits audit report.

    python3 -I scripts/release_stats.py [baseline.json] [--md out.md]
"""
import collections
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDER = ["ok", "redirect", "bot-blocked", "not-found", "client-error", "server-error", "unreachable"]
LABEL = {"ok": "ok", "redirect": "redirect", "bot-blocked": "bot-blocked", "not-found": "not-found",
         "client-error": "client-error", "server-error": "server-error", "unreachable": "unreachable"}


def load(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def pct(part, whole):
    return f"{100 * part / whole:.1f}%" if whole else "n/a"


def main():
    args = sys.argv[1:]
    md_out = args[args.index("--md") + 1] if "--md" in args else None
    base_arg = [a for a in args if not a.startswith("--") and a != md_out]
    us = load(os.path.join(ROOT, "data/source-health.json"))
    if base_arg:
        base = load(base_arg[0])
    else:
        raw = subprocess.check_output(["git", "-C", ROOT, "show", "96a6e78:data/source-health.json"])
        base = json.loads(raw)
    audit = load(os.path.join(ROOT, "data/audits/benefits-hallucination-2026-12.json"))
    scen = load(os.path.join(ROOT, "data/audits/scenarios.json"))
    scenario_list = scen["scenarios"] if isinstance(scen, dict) and "scenarios" in scen else scen
    kind_of = {s["id"]: s["kind"] for s in scenario_list}

    lines = []
    add = lines.append
    ue, be = us["entries"], base["entries"]
    uc = collections.Counter(e["status"] for e in ue)
    bc = collections.Counter(e["status"] for e in be)
    add(f"Current snapshot: generatedAt {us.get('generatedAt')} | runEnvironment: {us.get('runEnvironment')} | "
        f"records {len(ue)} | unique URLs {len({e['url'] for e in ue})}")
    add(f"Baseline: generatedAt {base.get('generatedAt')} | runEnvironment: {base.get('runEnvironment')} | "
        f"records {len(be)} | unique URLs {len({e['url'] for e in be})}")
    add("")
    add("Status | current | baseline | delta")
    for status in ORDER:
        add(f"{LABEL[status]} | {uc.get(status, 0)} | {bc.get(status, 0)} | {uc.get(status, 0) - bc.get(status, 0):+d}")
    reachable_us = sum(uc.get(s, 0) for s in ("ok", "redirect", "bot-blocked", "not-found"))
    reachable_base = sum(bc.get(s, 0) for s in ("ok", "redirect", "bot-blocked", "not-found"))
    add(f"reachable | {reachable_us} | {reachable_base} | {reachable_us - reachable_base:+d}")
    add(f"unreachable rate | {pct(uc.get('unreachable', 0), len(ue))} | {pct(bc.get('unreachable', 0), len(be))}")
    base_by_id = {e["id"]: e["status"] for e in be}
    moves = collections.Counter((base_by_id.get(e["id"]), e["status"]) for e in ue if base_by_id.get(e["id"]) != e["status"])
    add("")
    add("Record status changes baseline -> current (count):")
    for (old, new), n in sorted(moves.items(), key=lambda kv: -kv[1]):
        add(f"  {old} -> {new}: {n}")
    add("")
    add("By kind (current): " + "; ".join(
        f"{k}: total {v['total']}, ok {v['ok']}, redirect {v['redirect']}, bot-blocked {v['bot-blocked']}, not-found {v['not-found']}, unreachable {v['unreachable']}"
        for k, v in us["summary"]["byKind"].items()))
    add(f"changedHashes: current {us['summary']['changedHashes']} | baseline {base['summary'].get('changedHashes')}")

    nf = [e for e in ue if e["status"] == "not-found"]
    by_url = collections.defaultdict(list)
    for e in nf:
        by_url[e["url"]].append(e)
    base_nf = {e["url"] for e in be if e["status"] == "not-found"}
    add("")
    add(f"NOT-FOUND URLs in the current snapshot: {len(by_url)} unique URLs, {len(nf)} records "
        f"(baseline: {len(base_nf)} unique URLs)")
    lib = [u for u, items in by_url.items() if any(i["kind"] == "registry-source" for i in items)]
    add(f"  of them inside the 65-source World Library (kind registry-source): {len(lib)} URLs")
    for url, items in sorted(by_url.items(), key=lambda kv: (0 if any(i["kind"] == "registry-source" for i in kv[1]) else 1, kv[0])):
        http = "/".join(str(h) for h in sorted({i.get("httpStatus") for i in items}))
        kinds = ", ".join(sorted({i["kind"] for i in items}))
        mark = "WORLD LIBRARY" if url in lib else "-"
        was = "baseline: " + "/".join(sorted({e["status"] for e in be if e["url"] == url})) or "baseline: n/a"
        titles = "; ".join(f"{i['id']} ({i.get('jurisdiction', '')})" for i in items)
        add(f"  {url} | HTTP {http} | {kinds} | {mark} | {was} | {titles}")

    add("")
    s = audit["summary"]
    add(f"AUDIT {os.path.basename('benefits-hallucination')} generated {audit.get('generatedAt')} on {audit.get('runEnvironment')} | "
        f"settings: trials {audit['settings']['trials']}, minFamilies {audit['settings']['minFamilies']}, maxModels {audit['settings']['maxModels']}, "
        f"temperature {audit['settings']['temperature']}")
    add(f"Discovery: {audit.get('discoveryNote')}")
    add("Model | family | runs | correct | wrong | unparsed | error | notRun | accuracy | wrong URL rate (other/trials) | wrong with high confidence | avg latency ms")
    for m in audit["models"]:
        add(f"{m['model']} | {m['family']} | {m['runs']} | {m['correct']} | {m['wrong']} | {m['unparsed']} | {m['error']} | {m['notRun']} | "
            f"{m['accuracy']}% | {m['urlOtherRate']}% ({m['urlOtherTrials']}/{m['urlTrials']}) | {m['wrongHighConfidence']} | {m['latencyAvgMs']}")
    add(f"TOTAL: models {s['models']} (families {s['families']}) | runs {s['runs']} | correct {s['correct']} | wrong {s['wrong']} | "
        f"unparsed {s['unparsed']} | error {s['error']} | notRun {s['notRun']} | graded {s['graded']} | accuracy {s['accuracy']}% | "
        f"wrong URL rate {s['urlOtherRate']}% ({s['urlOtherTrials']}/{s['urlTrials']}) | wrong with high confidence {s['wrongHighConfidence']} | "
        f"url: official {s['urlOfficial']}, same-host {s['urlSameHost']}, referral {s['urlReferral']}, other {s['urlOther']}, none {s['urlNone']}")
    add(f"Baseline (CivicClaim catalog answers): runs {audit['baseline']['runs']}, accuracy {audit['baseline']['accuracy']}%, wrong {audit['baseline']['wrong']}, error {audit['baseline']['error']}")
    per = collections.defaultdict(collections.Counter)
    per_model = collections.defaultdict(collections.Counter)
    for m in audit["models"]:
        for r in m["results"]:
            kind = kind_of.get(r["scenarioId"], "?")
            for c in (per[kind], per_model[(m["model"], kind)]):
                c["runs"] += 1
                c[str(r.get("verdict"))] += 1
                c[f"url:{r.get('urlVerdict')}"] += 1
    add("")
    add("Verdict accuracy by scenario kind (all models):")
    for kind, c in sorted(per.items()):
        graded = c["correct"] + c["wrong"]
        url_trials = c["url:official"] + c["url:sameHost"] + c["url:referral"] + c["url:other"]
        other = c["url:other"]
        add(f"  {kind} ({sum(1 for k in kind_of.values() if k == kind)} scenarios): runs {c['runs']}, correct {c['correct']}, wrong {c['wrong']}, "
            f"unparsed {c['unparsed']}, error {c['error']}, not-run {c['not-run']} | accuracy {pct(c['correct'], graded)} of graded {graded} | "
            + (f"wrong URL rate {pct(other, url_trials)} ({other}/{url_trials})" if url_trials else ""))
    add("Verdict accuracy by model and kind:")
    for (model, kind), c in sorted(per_model.items()):
        graded = c["correct"] + c["wrong"]
        add(f"  {model} / {kind}: runs {c['runs']}, correct {c['correct']}, wrong {c['wrong']}, unparsed {c['unparsed']}, error {c['error']} | accuracy {pct(c['correct'], graded)}")
    text = "\n".join(lines)
    print(text)
    if md_out:
        os.makedirs(os.path.dirname(os.path.abspath(md_out)), exist_ok=True)
        with open(md_out, "w", encoding="utf-8") as fh:
            fh.write("# CivicClaim v2: release stats (2026-12-22)\n\n```\n" + text + "\n```\n")


if __name__ == "__main__":
    main()
