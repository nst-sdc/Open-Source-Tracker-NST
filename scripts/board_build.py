#!/usr/bin/env python3
"""Step 4 of the issue-board dataset: choose the issues and write data/board-issues.json.

Reads the per-repository findings (scripts/board_scan.py) and the dead
links (scripts/board_links.py), drops sandbox repositories, and picks
--total issues so that no organisation or repository is flooded: the
kinds a maintainer is most likely to welcome go first, and the per-repo and
per-org caps are relaxed only if the target is not reached.

    python3 scripts/board_build.py --out /tmp/hunt --findings f2 --total 1000
"""
import argparse, collections, glob, hashlib, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SANDBOX = re.compile(r"(^|[-_.])(poc|pocs|gsoc\d*|proposals?|sandbox|playground|experiments?|ideas|tutorials?|workshop|demo|test)($|[-_.])", re.I)
PRIORITY = ["twitter-icon", "dark-mode", "missing-asset", "viewport", "html-lang", "meta-description", "lorem", "img-alt", "stale-copyright", "actions-outdated", "ci-old-python", "ci-old-node", "py-yaml-load",
            "py-distutils", "py-imp", "py-unittest-aliases", "py-mutable-default", "js-react-legacy-lifecycle", "go-ioutil", "missing-tests", "dead-link", "broken-relative-link",
            "md-img-alt", "travis-badge", "compose-version", "py-utcnow", "py-logger-warn", "dockerfile-maintainer", "typos", "todo"]
RANK = {k: i for i, k in enumerate(PRIORITY)}


STUDENT_DIR = re.compile(r"(^|/)(gsoc[\w-]*|\w*(_[A-Za-z]+){3,})/", re.I)
NOT_WEB = re.compile(r"(^|/)(renderer|electron|xcode|pix|embedded|scripts?|containers?|unused|tools?|help|doc/html|html)/", re.I)


def denied(r, x):
    """Second look at a finding with the whole repository in view."""
    k, e = x["kind"], x["evidence"][0]
    path, text = e["path"], e["text"]
    if STUDENT_DIR.search(path) and k in ("missing-tests", "todo", "py-mutable-default", "py-utcnow", "py-logger-warn"):
        return True  # one student's project folder, not maintained code
    if k == "viewport" and (r["kind"] != "site" or NOT_WEB.search(path)):
        return True  # only pages of a public website need a viewport
    if k in ("html-lang", "img-alt") and (NOT_WEB.search(path) or "electron" in r["repo"].lower()):
        return True
    if k == "stale-copyright" and (path.startswith(".") or "generator" in text.lower() or "joomla" in text.lower()):
        return True
    if k == "py-mutable-default" and re.search(r"(^|/)(docs?|doxygen)/", path):
        return True
    return False


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); ap.add_argument("--findings", default="findings"); ap.add_argument("--total", type=int, default=1000)
    a = ap.parse_args()
    cands = []
    repos = {}
    for f in sorted(glob.glob(os.path.join(a.out, a.findings, "*.json"))):
        d = json.load(open(f))
        r = d["repo"]
        if SANDBOX.search(r["repo"]):
            continue
        repos[f"{r['owner']}/{r['repo']}"] = r
        for x in d["findings"]:
            if not denied(r, x):
                cands.append((r, x))
    dead_path = os.path.join(a.out, "dead-links.json")
    if os.path.exists(dead_path):
        by_file = collections.defaultdict(list)
        for l in json.load(open(dead_path)):
            full = f"{l['repo']['owner']}/{l['repo']['repo']}"
            if full in repos:
                by_file[(full, l["path"])].append(l)
        for (full, path), ls in by_file.items():
            urls = sorted({l["url"] for l in ls})
            title = f"Dead link in `{path}`: {urls[0]} returns {ls[0]['status']}" if len(urls) == 1 else f"{len(urls)} dead links in `{path}` (404 Not Found)"
            cands.append((repos[full], {
                "kind": "dead-link", "title": title, "difficulty": "easy", "labels": ["docs"],
                "why": "The page links to " + ("an address" if len(urls) == 1 else "addresses") + " that answered 404/410 (checked twice with a browser User-Agent on 2026-12-01): " + ", ".join(urls[:6]) + ". Readers following the docs hit a dead end.",
                "fix": "Open each link yourself first. Find where the content moved (the site's search, the project's new docs, or web.archive.org for the last good copy) and update the link; if the content is gone for good, link the closest current page or remove the sentence. Do not swap in a link you have not opened.",
                "evidence": [{"path": l["path"], "line": l["line"], "text": l["text"]} for l in ls][:8], "count": len(urls)}))

    # Problems seen in a real browser on the live sites and confirmed by eye
    # (scripts/board_site_issues.json). Where the source scan already found the
    # same thing in the same repository, the live page is added as evidence.
    # Website problems are only kept when a browser saw them on the live site:
    # scripts/board_live_issues.json (measured by scripts/board_live.py) and
    # the earlier hand-checked scripts/board_site_issues.json. The same kinds
    # found only by reading source files are dropped, because a line in a
    # template does not prove the published page shows the problem.
    WEB_ONLY = {"twitter-icon", "img-alt", "html-lang", "viewport", "stale-copyright", "dark-mode", "lorem", "meta-description", "missing-asset"}
    dropped = sum(1 for _, x in cands if x["kind"] in WEB_ONLY)
    cands = [c for c in cands if c[1]["kind"] not in WEB_ONLY]
    live_path = os.path.join(ROOT, "scripts", "board_live_issues.json")
    live = json.load(open(live_path)) if os.path.exists(live_path) else []
    have = {(s["repo"], s["kind"]) for s in live}
    site_path = os.path.join(ROOT, "scripts", "board_site_issues.json")
    for s in (json.load(open(site_path)) if os.path.exists(site_path) else []):
        if (s["repo"], s["kind"]) in have:
            continue
        url = s["evidence"][0].get("url")
        live.append({**s, "proof": "live", "liveUrl": url, "repro": "1. Open %s\n2. Look for what the description above says: %s" % (url, s["evidence"][0]["text"])})
    # Work that GSoC contributors listed as still pending in their final
    # reports (scripts/board_report_issues.json). These are added first, with
    # their own per-repository cap, and do not use up the caps below.
    report_path = os.path.join(ROOT, "scripts", "board_report_issues.json")
    reports = json.load(open(report_path)) if os.path.exists(report_path) else []
    cands.sort(key=lambda c: (RANK.get(c[1]["kind"], 99), -c[0]["stars"], c[0]["repo"], c[1]["title"]))
    picked, ids = [], set()
    per_repo, per_org, per_repo_kind = collections.Counter(), collections.Counter(), collections.Counter()
    live_per_repo = collections.Counter()
    for s in live:
        iid = hashlib.sha1(f"{s['repo']}|{s['kind']}|{s['liveUrl']}|{s['title']}".encode()).hexdigest()[:10]
        if iid in ids or live_per_repo[s["repo"]] >= 10:
            continue
        ids.add(iid); live_per_repo[s["repo"]] += 1
        picked.append({"id": iid, **{k: s[k] for k in ("org", "orgName", "repo", "sha", "kind", "title", "difficulty", "labels", "why", "fix", "evidence", "count", "proof", "liveUrl", "repro")}})
    # Issues written by hand for projects that were read closely
    # (scripts/board_project_notes.json), ahead of the scripted report items.
    notes_path = os.path.join(ROOT, "scripts", "board_project_notes.json")
    org_of = {full.lower(): (r["org"], r["orgName"]) for full, r in repos.items()}
    for pid, note in (json.load(open(notes_path)) if os.path.exists(notes_path) else {}).items():
        for s in note.get("issues", []):
            owner = s["repo"].split("/")[0].lower()
            org, org_name = next((v for k, v in org_of.items() if k.split("/")[0] == owner), (owner, s["repo"].split("/")[0]))
            iid = hashlib.sha1(f"{s['repo']}|gsoc-pending|{s['title']}".encode()).hexdigest()[:10]
            if iid in ids:
                continue
            ids.add(iid)
            picked.append({"id": iid, "org": org, "orgName": org_name, "repo": s["repo"], "sha": "HEAD", "kind": "gsoc-pending", "title": s["title"], "difficulty": s["difficulty"], "labels": s["labels"],
                           "why": s["why"], "fix": s["fix"], "evidence": s["evidence"], "count": 1, "proof": "report", "project": pid})
    report_per_repo = collections.Counter()
    for s in reports:
        iid = hashlib.sha1(f"{s['repo']}|gsoc-pending|{s['title']}".encode()).hexdigest()[:10]
        if iid in ids or report_per_repo[s["repo"]] >= 10:
            continue
        ids.add(iid); report_per_repo[s["repo"]] += 1
        picked.append({"id": iid, **{k: s[k] for k in ("org", "orgName", "repo", "sha", "kind", "title", "difficulty", "labels", "why", "fix", "evidence", "count")}, "proof": "report", **({"project": s["project"]} if s.get("project") else {})})
    for repo_cap, org_cap, weak_cap in ((5, 12, 1), (6, 14, 2), (8, 18, 2), (10, 24, 3), (12, 40, 3)):
        for r, x in cands:
            if len(picked) >= a.total:
                break
            full = f"{r['owner']}/{r['repo']}"
            ev0 = x["evidence"][0]
            iid = hashlib.sha1((f"{full}|{x['kind']}|{ev0['path']}|{ev0['line']}" + (f"|{x['title']}" if ev0["line"] == 0 else "")).encode()).hexdigest()[:10]
            if iid in ids or per_repo[full] >= repo_cap or per_org[r["org"]] >= org_cap:
                continue
            kind_cap = weak_cap if x["kind"] in ("todo", "typos", "broken-relative-link", "dead-link") else 3
            if per_repo_kind[(full, x["kind"])] >= kind_cap:
                continue
            ids.add(iid); per_repo[full] += 1; per_org[r["org"]] += 1; per_repo_kind[(full, x["kind"])] += 1
            picked.append({"id": iid, "org": r["org"], "orgName": r["orgName"], "repo": full, "sha": r["sha"], "kind": x["kind"], "title": x["title"], "difficulty": x["difficulty"],
                           "labels": x["labels"], "why": x["why"], "fix": x["fix"],
                           "evidence": [{"path": e["path"], "line": e["line"], "text": e["text"][:240], **({"url": e["url"]} if e.get("url") else {})} for e in x["evidence"][:6]], "count": x.get("count", len(x["evidence"])), "proof": "source"})
        if len(picked) >= a.total:
            break
    # Respect each repository's own contribution rules (scripts/board_rules.py):
    # where the guidelines say documentation-only or trivial pull requests are
    # closed unread, such issues are not offered at all; the other rules are
    # shown on every remaining issue of that repository.
    rules_path = os.path.join(a.out, "rules.json")
    rules = json.load(open(rules_path)) if os.path.exists(rules_path) else {}
    RULE_TEXT = {"no-docs-only": "Does not accept pull requests that only change documentation, typos, comments or formatting.", "cla": "Requires a signed Contributor License Agreement before a pull request is reviewed.", "dco": "Commits must be signed off (DCO): commit with `git commit -s`.", "issue-first": "Wants an issue opened or the change discussed before a pull request.", "assignment": "Has rules about issue assignment; read them before asking to be assigned.", "ai-policy": "Has a written policy on AI-assisted contributions; read it and follow it."}
    TRIVIAL = {"typos", "dead-link", "broken-relative-link", "md-img-alt", "stale-copyright", "todo", "travis-badge", "img-alt", "meta-description", "html-lang", "lorem"}
    before = len(picked)
    picked = [p for p in picked if not ("no-docs-only" in rules.get(p["repo"], {}) and (p["kind"] in TRIVIAL or (p["kind"] == "gsoc-pending" and "docs" in p["labels"] and "code" not in p["labels"])))]
    refused = before - len(picked)
    for p in picked:
        found = rules.get(p["repo"], {})
        if found:
            p["rules"] = [RULE_TEXT[k] for k in found if k in RULE_TEXT]
            first = next(iter(found.values()))
            p["rulesUrl"] = "https://github.com/%s/blob/HEAD/%s" % (p["repo"], first["path"])
    # browser-confirmed issues first, then source, then report items
    picked.sort(key=lambda p: {"live": 0, "source": 1, "report": 2}[p["proof"]])
    # interleave so one organisation does not fill a screen
    by_org = collections.defaultdict(list)
    for p in picked:
        by_org[p["org"]].append(p)
    order, queues = [], sorted(by_org.values(), key=lambda q: -len(q))
    while any(queues):
        for q in queues:
            if q:
                order.append(q.pop(0))
    json.dump(order, open(os.path.join(ROOT, "data", "board-issues.json"), "w"), ensure_ascii=False, indent=0)
    print(len(order), "issues,", len(by_org), "orgs,", len({p["repo"] for p in order}), "repos; seen live:", sum(live_per_repo.values()), "from GSoC reports:", sum(report_per_repo.values()), "source-only website issues dropped:", dropped, "refused by the repository's own rules:", refused, "issues carrying rules:", sum(1 for p in order if p.get("rules")))
    print("by kind:", collections.Counter(p["kind"] for p in order).most_common())
    print("by difficulty:", collections.Counter(p["difficulty"] for p in order).most_common())
    print("by label:", collections.Counter(l for p in order for l in p["labels"]).most_common())


main()
