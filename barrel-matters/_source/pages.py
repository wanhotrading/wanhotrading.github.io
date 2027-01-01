"""Build the static terminal, or explicitly update a deployed site's data only."""
import argparse
import base64
import hashlib
import json
from datetime import datetime
from pathlib import Path
import re
import subprocess

import watch
import web
import wti

BRANCH = "gh-pages"


def verify_public(data, previous=None):
    """Never publish an empty, older or incomplete replacement for existing history."""
    rows = data["book"]
    if not data["eia"].get("verified") or not any(
            "eia" in r.get("crude", {}) for r in rows.values()):
        raise ValueError("A verified EIA observation is required")
    if not any("gap" in r.get("crude", {}) for r in rows.values()):
        raise ValueError("No matched public API and EIA crude changes")
    for name in ("apiCalendar", "eiaCalendar"):
        if not data.get(name):
            raise ValueError("No dates in "+name)
    if not previous:
        return
    if datetime.fromisoformat(data["checked"]) < datetime.fromisoformat(previous["checked"]):
        raise ValueError("The published snapshot is newer")
    for w, group in previous["book"].items():
        for key, record in group.items():
            now = rows.get(w, {}).get(key, {})
            for field in ("eia", "api", "apiForecast", "eiaForecast", "level"):
                if record.get(field) is not None and now.get(field) is None:
                    raise ValueError(f"Missing previously published {key} {field} for {w}")
    if not set(previous["reports"]) <= set(data["reports"]):
        raise ValueError("Historical releases would be lost")
    cutoff = datetime.fromisoformat(data["checked"]).timestamp() - wti.HISTORY_DAYS*86400
    for resolution in wti.RESOLUTIONS:
        prior = previous.get("wti", {}).get(resolution, [])
        new = data.get("wti", {}).get(resolution, [])
        keep = {row[0] for row in prior if row[0] >= cutoff}
        if keep.difference(row[0] for row in new):
            raise ValueError("Previously displayed WTI observations would be lost")


def assets():
    files = {k: (web.PUBLIC/k).read_bytes() for k in web.ASSETS}
    worker = (web.PUBLIC.parent/"offline.js").read_text()
    build_id = hashlib.sha256(b"".join(files.values())+worker.encode()).hexdigest()[:12]
    # All paths are relative to the project, including imports from ES modules.
    for name, raw in files.items():
        if name.endswith((".js", ".css", ".html")):
            content = raw.decode()
            if name == "index.html":
                if 'data-feed="data"' not in content:
                    raise ValueError("Missing static feed selector")
                content = content.replace('data-feed="data"', 'data-feed="data.json"')
            for asset in web.ASSETS:
                if asset.endswith((".js", ".css", ".webp", ".png", ".woff2")):
                    content = content.replace("./"+asset, "./"+asset+"?v="+build_id)
            files[name] = content.encode()
    precache = [name+"?v="+build_id for name in web.ASSETS
                if name.endswith((".js", ".css", ".woff2", ".png", ".webp"))]
    files["offline.js"] = worker.replace("__BUILD__", build_id).replace("__ASSETS__", json.dumps(precache)).encode()
    files[".nojekyll"] = b""
    return files


def build(directory, state):
    data = web.snapshot(state)
    verify_public(data)
    files = assets()
    files["data.json"] = web.encode(data)
    for name, content in files.items():
        watch.atomic_write(directory/name, content)
    return data


def gh(args, payload=None):
    command = ["gh", "api", *args]
    if payload:
        command.extend(["--input", "-"])
    out = subprocess.run(command, input=web.encode(payload) if payload else None, check=True,
                         stdout=subprocess.PIPE, timeout=60)
    return json.loads(out.stdout)


def meaningful(data):
    base = {k: data[k] for k in ("book", "reports", "apiCalendar", "eiaCalendar", "urls")}
    base["wti"] = {k: data.get("wti", {}).get(k, []) for k in wti.RESOLUTIONS}
    return base


def sync(repo, state, *, branch=BRANCH, folder=""):
    if not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("Expected owner/repository")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", branch) or not re.fullmatch(r"[A-Za-z0-9_-]*", folder):
        raise ValueError("Expected a simple branch and project folder")
    data = web.snapshot(state)
    path = f"repos/{repo}/contents/" + (folder+"/" if folder else "") + "data.json"
    current = gh([path+"?ref="+branch])
    if current.get("type") != "file":
        raise ValueError("Cannot verify the published snapshot")
    if current.get("encoding") == "base64":
        previous = json.loads(base64.b64decode(current["content"]))
    elif current.get("encoding") == "none" and current.get("size", 0) > 1_000_000:
        # Contents API omits base64 payloads over 1 MB. Read the immutable blob
        # identified by the same SHA that protects the conditional write.
        blob = gh([f"repos/{repo}/git/blobs/{current['sha']}"])
        if blob.get("sha") != current["sha"] or blob.get("encoding") != "base64":
            raise ValueError("Cannot verify the published blob")
        previous = json.loads(base64.b64decode(blob["content"]))
    else:
        raise ValueError("Cannot verify the published snapshot")
    verify_public(data, previous)
    if meaningful(previous) == meaningful(data):
        return False
    if data["eiaIssues"] and all(not v["ok"] for v in data["marketFeeds"].values()):
        raise ValueError("No successful checks available for publication")
    # A concurrent publisher invalidates the SHA, so an older writer cannot win.
    gh(["--method", "PUT", path], {
        "message": "Refresh Barrel Matters inventories, calendar and WTI reactions",
        "branch": branch,
        "sha": current["sha"],
        "content": base64.b64encode(web.encode(data)).decode("ascii"),
    })
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    build_parser = commands.add_parser("build", help="Export the current validated snapshot and terminal")
    build_parser.add_argument("directory", type=Path)
    sync_parser = commands.add_parser("sync", help="Refresh and publish changes to an existing Pages site")
    sync_parser.add_argument("repo", help="GitHub owner/repository of the existing deployment")
    sync_parser.add_argument("--branch", default=BRANCH)
    sync_parser.add_argument("--folder", default="", help="Project folder for a shared Pages repository")
    args = parser.parse_args()
    if args.action == "build":
        result = build(args.directory, watch.read())
        print(f"Built {len(result['reports'])} report weeks in {args.directory}")
    else:
        print("Published new inventory data." if sync(args.repo, watch.update(True), branch=args.branch,
                                                     folder=args.folder)
              else "No changes to publish.")
