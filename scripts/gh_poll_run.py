#!/usr/bin/env python3
"""Wait for the latest workflow_dispatch run of one workflow on a given commit.

The token is read from the GH_TOKEN environment variable and never printed.
Only runs whose head_sha starts with the given prefix are considered, so a
finished run of an older commit cannot be mistaken for the new one.

    GH_TOKEN=... python3 -I scripts/gh_poll_run.py <workflow-file> <head-sha> [max_polls] [interval_s]
"""
import json
import os
import sys
import time
import urllib.request

REPO = "bpecha14-ops/recovery-os"


def latest_run(workflow, head, token):
    query = f"actions/workflows/{workflow}/runs?event=workflow_dispatch&per_page=10"
    req = urllib.request.Request(f"https://api.github.com/repos/{REPO}/{query}", headers={
        "Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        runs = [r for r in json.load(resp).get("workflow_runs", [])
                if r["head_sha"].startswith(head)]
    return max(runs, key=lambda r: r["id"]) if runs else None


def main():
    workflow, head = sys.argv[1], sys.argv[2]
    max_polls = int(sys.argv[3]) if len(sys.argv) > 3 else 18
    interval = int(sys.argv[4]) if len(sys.argv) > 4 else 30
    token = os.environ["GH_TOKEN"]
    run = None
    for _ in range(max_polls):
        run = latest_run(workflow, head, token)
        stamp = time.strftime("%H:%M:%S")
        if run is None:
            print(f"{stamp} no dispatch run for {head} listed yet", flush=True)
        else:
            print(f"{stamp} run {run['id']} | {run['status']} | {run['conclusion']} | "
                  f"{run['head_sha'][:7]} | {run['created_at']} | {run['html_url']}", flush=True)
            if run["status"] == "completed":
                print(f"FINAL {run['id']} | {run['conclusion']} | {run['head_sha'][:7]}")
                return
        time.sleep(interval)
    sys.exit("run did not complete within the polling window")


if __name__ == "__main__":
    main()
