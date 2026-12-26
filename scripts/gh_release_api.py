#!/usr/bin/env python3
"""Release-time GitHub API checks.

The token is read from the GH_TOKEN environment variable and never printed,
logged or written anywhere.

    GH_TOKEN=... python3 -I scripts/gh_release_api.py verify
        GET /user and GET /repos/<owner>/<repo>; prints only the login and
        booleans (push / admin / pull permission, default branch).
    GH_TOKEN=... python3 -I scripts/gh_release_api.py dispatch <workflow-file>
        Starts a workflow_dispatch run of that workflow on main.
"""
import json
import os
import sys
import urllib.error
import urllib.request

REPO = "bpecha14-ops/recovery-os"
TOKEN = os.environ.get("GH_TOKEN", "")


def call(path, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "civicclaim-release-check",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read()
            return resp.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        return e.code, {}
    except Exception as e:  # network failure: report the class only
        print(f"{method} {path} -> error {type(e).__name__}")
        sys.exit(1)


def main():
    if not TOKEN:
        print("GH_TOKEN is not set")
        sys.exit(1)
    mode = sys.argv[1]
    if mode == "verify":
        s_user, user = call("/user")
        s_repo, repo = call(f"/repos/{REPO}")
        perm = repo.get("permissions", {}) if isinstance(repo, dict) else {}
        print(
            f"/user -> HTTP {s_user} login={user.get('login') if isinstance(user, dict) else None}"
            f" | /repos/{REPO} -> HTTP {s_repo} push={bool(perm.get('push'))}"
            f" admin={bool(perm.get('admin'))} pull={bool(perm.get('pull'))}"
            f" default_branch={repo.get('default_branch') if isinstance(repo, dict) else None}"
        )
        sys.exit(0 if s_user == 200 and s_repo == 200 and perm.get("push") else 1)
    if mode == "dispatch":
        s, _ = call(f"/repos/{REPO}/actions/workflows/{sys.argv[2]}/dispatches", "POST", {"ref": "main"})
        print(f"dispatch {sys.argv[2]} on main -> HTTP {s} ({'accepted' if s == 204 else 'not accepted'})")
        sys.exit(0 if s == 204 else 1)
    print(__doc__)
    sys.exit(2)


if __name__ == "__main__":
    main()
