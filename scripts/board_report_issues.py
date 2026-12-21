#!/usr/bin/env python3
"""Turn the "what is left" parts of GSoC final reports into board issues.

Reads what scripts/board_reports.py downloaded and writes
scripts/board_report_issues.json, which scripts/board_build.py merges into
the board. One issue per pending item a contributor listed under a heading
such as "Future work", "What's left to do" or "Remaining work", or left as
an unticked checkbox. The contributor's own words are kept as the evidence.

    python3 scripts/board_report_issues.py --gsoc ~/oss-board-hunt/gsoc --repos ~/oss-board-hunt/repos.json
"""
import argparse
import collections
import glob
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

HEAD = re.compile(r"^\s*(#{1,6})\s*(.+?)\s*#*\s*$")
BOLD = re.compile(r"^\s*(?:\*\*|__)(.{3,70}?)(?:\*\*|__):?\s*$")
PEND = re.compile(
    r"future (work|scope|plans?|improvements?|enhancements?|goals|directions|tasks|development)|^future$|"
    r"pending|remaining|what(['’]?s| is| was)? (left|remains|not done|next|missing)|left to do|left undone|"
    r"\bto[- ]?do\b|next steps?|not (yet )?(done|completed?|implemented|finished|merged)|incomplete|unfinished|"
    r"known (issues|limitations|bugs|problems)|^limitations|work in progress|open (issues|tasks|items|work)|"
    r"yet to be|still (to|needs)|further work|post[- ]gsoc|after gsoc|beyond gsoc|road ?map|could be improved|stretch goals",
    re.I)
# headings that match PEND by accident
NOT_PEND = re.compile(r"completed|completion of|what shipped|what (i|we) (did|done|built|learned)|table of contents|acknowledg|merged pull", re.I)
BULLET = re.compile(r"^(\s*)(?:[-*+•]|\d{1,2}[.)])\s+(.*)$")
DONE = re.compile(r"^\s*(\[x\]|✅|✔|☑|~~)|\b(merged|done|completed|finished|implemented)\s*[.!)]*\s*$", re.I)
GH = re.compile(r"https?://github\.com/([A-Za-z0-9][A-Za-z0-9-]{0,38})/([A-Za-z0-9._-]+)(/pull/\d+)?")
NOISE = re.compile(
    r"thank|grateful|mentor(s|ship)? (for|who)|i (plan|intend|hope|will|would love|look forward|am excited|want) to (continue|keep|stay|remain|contribut)|"
    r"stay(ing)? (involved|active|connected)|continue (to )?contribut|keep contributing|long[- ]term contributor|"
    r"looking forward|community bonding|my journey|learned a lot|linkedin|^contact|^email|feel free", re.I)
VAGUE = re.compile(r"^(more|further|additional|other|general|various|some)?\s*(improvements?|enhancements?|optimi[sz]ations?|bug ?fix(es)?|testing|documentation|refactoring|features?|polish(ing)?|maintenance|etc)\.?$", re.I)
STARTS_DONE = re.compile(r"^([\w /-]{0,40}:\s*)?(implemented|updated|added|completed|merged|created|built|fixed|wrote|shipped|delivered|finished)\b", re.I)
RESERVED = {"orgs", "sponsors", "features", "topics", "marketplace", "settings", "user-attachments", "apps", "about", "login", "notifications", "collections"}


def strip_md(s):
    s = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", s)
    s = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", s)
    s = re.sub(r"<[^>]{1,80}>", "", s)
    s = re.sub(r"[*_`~]{1,3}", "", s)
    s = re.sub(r"^\s*\[\s?\]\s*", "", s)
    return re.sub(r"\s+", " ", s).strip(" -:;")


def heading_of(line):
    m = HEAD.match(line)
    if m:
        return len(m.group(1)), strip_md(m.group(2))
    m = BOLD.match(line)
    if m:
        return 7, strip_md(m.group(1))
    return None


def sections(text):
    """Yield (heading, [lines]) for every pending-type section."""
    lines, i = text.split("\n"), 0
    fence = False
    marks = []
    for n, line in enumerate(lines):
        if line.strip().startswith("```"):
            fence = not fence
        if fence:
            continue
        h = heading_of(line)
        if h:
            marks.append((n, h[0], h[1]))
    for k, (n, level, title) in enumerate(marks):
        clean = re.sub(r"^[\d.\s)]+|\[[¶#]\].*$", "", title).strip()
        if not PEND.search(clean) or NOT_PEND.search(clean) or len(clean) > 70:
            continue
        end = len(lines)
        for n2, level2, _ in marks[k + 1:]:
            if level2 <= level:
                end = n2
                break
        yield clean, lines[n + 1:end]


def items_of(body):
    """Split a section body into items: top-level bullets, else paragraphs."""
    out, cur, base, fence = [], None, None, False
    paras, para = [], []
    for line in body:
        if line.strip().startswith("```"):
            fence = not fence
            continue
        if fence:
            continue
        h = heading_of(line)
        m = BULLET.match(line)
        if m and (base is None or len(m.group(1)) <= base):
            base = len(m.group(1)) if base is None else base
            if cur:
                out.append(cur)
            cur = [m.group(2)]
        elif h:  # a sub-heading: treat as an item lead-in
            if cur:
                out.append(cur)
            cur = [h[1] + ":"]
            base = None
        elif cur is not None and line.strip():
            cur.append(BULLET.sub(r"\2", line).strip())
        if line.strip():
            para.append(line.strip())
        elif para:
            paras.append(" ".join(para)); para = []
    if cur:
        out.append(cur)
    if para:
        paras.append(" ".join(para))
    if out:
        return [" ".join(x) for x in out]
    return paras


def repo_for(text, item, owners, known):
    """The upstream repository a pending item belongs to, or None."""
    def tally(s, weight_pull=3):
        c = collections.Counter()
        for m in GH.finditer(s):
            o, r = m.group(1), re.sub(r"\.git$", "", m.group(2))
            if o.lower() in RESERVED or r.lower() in ("", "pull", "issues"):
                continue
            c[(o, r)] += weight_pull if m.group(3) else 1
        return c
    for src in (item, text):
        c = tally(src)
        own = [(n, k) for k, n in c.items() if k[0].lower() in owners]
        if own:
            return "%s/%s" % max(own)[1]
    # no link to an organisation repo: accept a repo PRs were opened against
    c = collections.Counter()
    for m in GH.finditer(text):
        if m.group(3) and m.group(1).lower() not in RESERVED and m.group(1).lower() not in known:
            c[(m.group(1), re.sub(r"\.git$", "", m.group(2)))] += 1
    if c and c.most_common(1)[0][1] >= 2:
        return "%s/%s" % c.most_common(1)[0][0]
    return None


def classify(s):
    low = s.lower()
    labels, diff = ["gsoc"], "hard"
    if re.search(r"\b(docs?|documentation|tutorials?|readme|guide|wiki|docstrings?|examples?|blog post)\b", low):
        labels.append("docs"); diff = "medium"
    if re.search(r"\b(tests?|testing|coverage|benchmarks?|ci|e2e|unit[- ]tests?|fuzz)\b", low):
        labels.append("tests"); diff = "medium"
    if re.search(r"\b(ui|ux|frontend|front-end|css|theme|dark mode|responsive|layout|design|accessibilit|a11y|icons?)\b", low):
        labels.append("ui")
    if re.search(r"\b(bug|fix|crash|regression|broken|fails?|flaky|edge cases?)\b", low):
        labels.append("bug")
    if len(labels) == 1:
        labels.append("code")
    return diff, labels


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gsoc", required=True)
    ap.add_argument("--repos", required=True)
    ap.add_argument("--per-project", type=int, default=5)
    a = ap.parse_args()
    gsoc = os.path.expanduser(a.gsoc)
    known = json.load(open(os.path.expanduser(a.repos)))
    owners_by_org = collections.defaultdict(set)
    sha = {}
    for r in known:
        owners_by_org[r["org"]].add(r["owner"].lower())
        sha["%s/%s" % (r["owner"], r["repo"])] = r["sha"]
    projects = {p["id"]: p for p in json.load(open(os.path.join(gsoc, "projects.json")))}
    out, stats = [], collections.Counter()
    for f in sorted(glob.glob(os.path.join(gsoc, "reports", "*.json"))):
        rec = json.load(open(f))
        p = projects.get(rec["id"])
        text = rec.get("text") or ""
        if not p or len(text) < 300:
            stats["no report text"] += 1
            continue
        found = []
        for heading, body in sections(text):
            for it in items_of(body):
                found.append((heading, it))
        for m in re.finditer(r"^\s*[-*+]\s*\[ \]\s+(.+)$", text, re.M):
            found.append(("Unticked checklist item", m.group(1)))
        if not found:
            stats["no pending section"] += 1
            continue
        seen, kept = set(), 0
        personal = {(p.get("contributor_display_name") or "").lower()} | {x.lower() for x in re.findall(r"github\.com/([A-Za-z0-9-]+)", rec["url"]) if x.lower() not in owners_by_org.get(p["organization_slug"], set())}
        owners = owners_by_org.get(p["organization_slug"], set())
        for heading, raw in found:
            plain = strip_md(raw)
            key = plain.lower()[:60]
            if key in seen or DONE.search(raw) or NOISE.search(plain) or VAGUE.match(plain):
                continue
            if STARTS_DONE.match(plain):
                continue
            if not 30 <= len(plain) <= 700 or len(plain.split()) < 5:
                continue
            seen.add(key)
            repo = repo_for(text, raw, owners, personal)
            if not repo:
                stats["item without a repo"] += 1
                continue
            title = plain
            m = re.search(r"(?<=[a-z0-9)])[.;!?](\s|$)", plain[40:])
            if m:
                title = plain[:40 + m.start()]
            if len(title) > 110:
                title = title[:107].rsplit(" ", 1)[0] + "…"
            diff, labels = classify(plain)
            mentors = ", ".join(p.get("mentor_names") or [])
            out.append({
                "org": p["organization_slug"], "orgName": p["organization_name"], "repo": repo,
                "sha": sha.get(repo, "HEAD"), "kind": "gsoc-pending",
                "title": title[0].upper() + title[1:], "difficulty": diff, "labels": labels,
                "why": "Left unfinished by the GSoC 2026 project \"%s\" (contributor %s%s). In the final report, under \"%s\", the contributor wrote: \"%s\"" % (
                    p["title"].strip(), p.get("contributor_display_name") or "unknown", "; mentors " + mentors if mentors else "", heading, plain[:600]),
                "fix": "Read the whole final report first, then the pull requests it links, so you know what already exists. Search the repository's issues and pull requests to check nobody has finished this since the report was written. If it is still open, say what you plan to do in the project's chat or issue tracker before writing code, since this continues someone else's work. Start with the smallest useful slice and send it as one pull request.",
                "evidence": [{"path": "GSoC 2026 final report: " + heading, "line": 0, "text": plain[:240], "url": rec["url"]}],
                "count": 1, "project": rec["id"],
            })
            kept += 1
            if kept >= a.per_project:
                break
        stats["projects with issues" if kept else "projects with nothing usable"] += 1
    dest = os.path.join(ROOT, "scripts", "board_report_issues.json")
    json.dump(out, open(dest, "w"), ensure_ascii=False, indent=1)
    print(len(out), "issues from", len({o["project"] for o in out}), "projects,", len({o["org"] for o in out}), "orgs,", len({o["repo"] for o in out}), "repos")
    print(dict(stats))
    print(collections.Counter(o["difficulty"] for o in out), collections.Counter(l for o in out for l in o["labels"]))


if __name__ == "__main__":
    main()
