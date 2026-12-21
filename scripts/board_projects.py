#!/usr/bin/env python3
"""Build the board's project list: every finished GSoC project of the year
as a place to start, with what its contributor said is still left to do.

    python3 scripts/board_projects.py --gsoc ~/oss-board-hunt/gsoc --repos ~/oss-board-hunt/repos.json --rules ~/oss-board-hunt/rules.json

Writes scripts/board_projects.json (uploaded with the issue list; never in
the repository). Per project: the report link, the repository, the pending
items from the report, the repository's contribution rules
(scripts/board_rules.py) and how its pull requests have fared (merged,
closed unmerged, open; fetched once from GitHub and kept in
<gsoc>/pr_stats.json). Hand-written notes for projects that were looked at
closely live in scripts/board_project_notes.json and override the rest.
"""
import argparse
import collections
import html
import importlib.util
import json
import os
import re
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("ri", os.path.join(ROOT, "scripts", "board_report_issues.py"))
ri = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ri)
rspec = importlib.util.spec_from_file_location("rules", os.path.join(ROOT, "scripts", "board_rules.py"))
rules_mod = importlib.util.module_from_spec(rspec)
rspec.loader.exec_module(rules_mod)


def pr_stats(repos, path):
    """merged / closed-unmerged / open pull request counts per repository."""
    stats = json.load(open(path)) if os.path.exists(path) else {}
    todo = [r for r in repos if r not in stats]
    for i in range(0, len(todo), 40):
        part = todo[i:i + 40]
        q = "{" + " ".join(
            'r%d: repository(owner:"%s", name:"%s") { merged: pullRequests(states:MERGED){totalCount} closed: pullRequests(states:CLOSED){totalCount} open: pullRequests(states:OPEN){totalCount} isArchived }' % (
                n, r.split("/")[0], r.split("/")[1]) for n, r in enumerate(part)) + "}"
        res = subprocess.run(["gh", "api", "graphql", "-f", "query=" + q], capture_output=True, text=True)
        try:
            data = json.loads(res.stdout).get("data") or {}
        except ValueError:
            data = {}
        for n, r in enumerate(part):
            v = data.get("r%d" % n)
            stats[r] = {"merged": v["merged"]["totalCount"], "closed": v["closed"]["totalCount"], "open": v["open"]["totalCount"], "archived": v["isArchived"]} if v else None
        json.dump(stats, open(path, "w"))
    return stats


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gsoc", required=True)
    ap.add_argument("--repos", required=True)
    ap.add_argument("--rules", required=True)
    a = ap.parse_args()
    gsoc = os.path.expanduser(a.gsoc)
    known = json.load(open(os.path.expanduser(a.repos)))
    rules = json.load(open(os.path.expanduser(a.rules)))
    notes_path = os.path.join(ROOT, "scripts", "board_project_notes.json")
    notes = json.load(open(notes_path)) if os.path.exists(notes_path) else {}
    owners_by_org = collections.defaultdict(set)
    for r in known:
        owners_by_org[r["org"]].add(r["owner"].lower())
    projects = []
    for p in json.load(open(os.path.join(gsoc, "projects.json"))):
        f = os.path.join(gsoc, "reports", p["id"] + ".json")
        rec = json.load(open(f)) if os.path.exists(f) else {"text": "", "url": p.get("project_code_url") or ""}
        text = rec.get("text") or ""
        note = notes.get(p["id"], {})
        owners = owners_by_org.get(p["organization_slug"], set())
        personal = {(p.get("contributor_display_name") or "").lower()}
        pending, seen = [], set()
        for heading, body in ri.sections(text):
            for raw in ri.items_of(body):
                plain = ri.strip_md(raw)
                if plain.lower()[:60] in seen or ri.DONE.search(raw) or ri.NOISE.search(plain) or ri.VAGUE.match(plain) or ri.STARTS_DONE.match(plain) or len(plain) < 30 or re.search(r"\b(complete|shipped|landed|✅)\s*$", plain, re.I):
                    continue
                seen.add(plain.lower()[:60])
                pending.append(plain if len(plain) <= 420 else plain[:417].rsplit(" ", 1)[0] + "…")
        repo = note.get("repo") or (ri.repo_for(text, "", owners, personal) if text else None) or ""
        summary = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", p.get("abstract_html") or ""))).strip()
        projects.append({
            "id": p["id"], "org": p["organization_slug"], "orgName": p["organization_name"], "title": p["title"].strip(),
            "contributor": p.get("contributor_display_name") or "", "mentors": p.get("mentor_names") or [],
            "summary": summary if len(summary) <= 600 else summary[:597].rsplit(" ", 1)[0] + "…",
            "tech": (p.get("tech_tags") or [])[:8], "reportUrl": rec.get("url") or p.get("project_code_url") or "", "repo": repo,
            "done": note.get("done", []), "pending": note.get("pending") or pending[:8],
            "closedWhy": note.get("closedWhy", []), "howTo": note.get("howTo", []), "checked": bool(note),
        })
    stats = pr_stats(sorted({p["repo"] for p in projects if p["repo"]}), os.path.join(gsoc, "pr_stats.json"))
    for p in projects:
        s = stats.get(p["repo"]) if p["repo"] else None
        if s:
            p["prs"] = {"merged": s["merged"], "closed": s["closed"], "open": s["open"]}
            if s.get("archived"):
                p["archived"] = True
        rules_repo = notes.get(p["id"], {}).get("rulesFrom") or p["repo"]
        p["rules"] = [rules_mod.RULES[k][1] for k in rules.get(rules_repo, {})] if rules_repo else []
    # closely checked projects first, then those with something left to do
    projects.sort(key=lambda p: (not p["checked"], not p["pending"], p["orgName"].lower(), p["title"].lower()))
    json.dump(projects, open(os.path.join(ROOT, "scripts", "board_projects.json"), "w"), ensure_ascii=False, indent=0)
    print(len(projects), "projects;", sum(1 for p in projects if p["pending"]), "with pending items;", sum(1 for p in projects if p["repo"]), "with a repository;",
          sum(1 for p in projects if p["rules"]), "with contribution rules;", sum(1 for p in projects if p["checked"]), "checked by hand")


if __name__ == "__main__":
    main()
