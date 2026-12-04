#!/usr/bin/env python3
"""Step 1 of the issue-board dataset: list each GSoC org's repositories.

Reads data/gsoc-orgs.json, keeps the orgs of one GSoC year, asks GitHub
(GraphQL, GITHUB_TOKEN from the environment or .env.local) for each org's
repositories, and picks the ones worth scanning: the website/docs repos and
the most-starred active code repos. Writes <out>/repos.json.

    python3 scripts/board_repos.py --year 2026 --out /tmp/hunt
"""
import argparse, json, os, re, sys, time, urllib.request, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_RE = re.compile(r"(^|[-_.])(website|web|www|site|homepage|landing|docs?|documentation|blog|github\.io)($|[-_.])", re.I)

def token():
    t = os.environ.get("GITHUB_TOKEN")
    if t: return t
    for line in open(os.path.join(ROOT, ".env.local")):
        if line.startswith("GITHUB_TOKEN="):
            return line.split("=", 1)[1].strip().strip('"')
    sys.exit("no GITHUB_TOKEN")

Q = """query($login:String!){ repositoryOwner(login:$login){ repositories(first:100, isFork:false, orderBy:{field:STARGAZERS,direction:DESC}){ nodes{ name isArchived isPrivate diskUsage stargazerCount pushedAt homepageUrl hasIssuesEnabled primaryLanguage{name} defaultBranchRef{ name target{ oid } } } } } }"""

def gql(tok, login):
    req = urllib.request.Request("https://api.github.com/graphql", data=json.dumps({"query": Q, "variables": {"login": login}}).encode(),
                                 headers={"Authorization": "Bearer " + tok, "User-Agent": "board-scan"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception as e:
            err = e; time.sleep(3 * (attempt + 1))
    return {"errors": str(err)}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--year", type=int, default=2026); ap.add_argument("--out", required=True)
    ap.add_argument("--code-repos", type=int, default=3); ap.add_argument("--site-repos", type=int, default=2); ap.add_argument("--max-mb", type=int, default=120)
    a = ap.parse_args()
    tok = token()
    orgs = [o for o in json.load(open(os.path.join(ROOT, "data/gsoc-orgs.json"))) if a.year in o["years"] and o.get("github")]
    cutoff = (datetime.datetime.utcnow() - datetime.timedelta(days=270)).isoformat()
    out = []
    for i, o in enumerate(orgs):
        d = gql(tok, o["github"])
        nodes = (((d.get("data") or {}).get("repositoryOwner") or {}).get("repositories") or {}).get("nodes") or []
        live = [n for n in nodes if not n["isArchived"] and not n["isPrivate"] and n["defaultBranchRef"] and n["pushedAt"] > cutoff and n["diskUsage"] and n["diskUsage"] < a.max_mb * 1024]
        sites = [n for n in live if SITE_RE.search(n["name"])][: a.site_repos]
        code = [n for n in live if n not in sites and n["hasIssuesEnabled"]][: a.code_repos]
        for kind, group in (("site", sites), ("code", code)):
            for n in group:
                out.append({"org": o["slug"], "orgName": o["name"], "owner": o["github"], "repo": n["name"], "kind": kind, "stars": n["stargazerCount"],
                            "lang": (n["primaryLanguage"] or {}).get("name"), "branch": n["defaultBranchRef"]["name"], "sha": n["defaultBranchRef"]["target"]["oid"], "kb": n["diskUsage"], "homepage": n["homepageUrl"] or o.get("url")})
        print(f"{i+1}/{len(orgs)} {o['github']}: {len(nodes)} repos -> {len(sites)} site, {len(code)} code" + ("  ERR " + str(d.get("errors"))[:120] if d.get("errors") else ""), flush=True)
    os.makedirs(a.out, exist_ok=True)
    json.dump(out, open(os.path.join(a.out, "repos.json"), "w"), indent=1)
    print(len(out), "repos,", sum(r["kb"] for r in out) // 1024, "MB")

main()
