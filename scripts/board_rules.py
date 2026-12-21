#!/usr/bin/env python3
"""Read each repository's contribution guidelines and note the rules that
decide whether a newcomer's pull request is even looked at.

Some projects close documentation-only or typo pull requests unread, or
review nothing until a Contributor License Agreement is signed. The board
must not send students into those walls, so scripts/board_build.py uses the
output to drop issues a repository says it will not accept and to show the
remaining rules on every issue of that repository.

    python3 scripts/board_rules.py --out ~/oss-board-hunt     # writes <out>/rules.json
"""
import argparse
import glob
import gzip
import json
import os
import re

GUIDE = re.compile(r"(^|/)(contributing|contribute|contribution[_-]?guidelines?|pull_request_template|code_of_conduct|ai[_-]?policy|developer[_-]?guide)[\w.-]*\.(md|rst|txt|adoc)$|(^|/)CONTRIBUTING$", re.I)
RULES = {
    "no-docs-only": (
        re.compile(r"(do(es)?|will|can)\s*\**\s*not\**\s+(accept|consider|review|merge)\s+(pull requests|prs|contributions|patches)[^.]{0,60}(only|solely|merely|just)[^.]{0,120}(documentation|typo|whitespace|formatting|cosmetic|trivial)"
                   r"|(typo|spelling|whitespace|cosmetic|trivial)[- ]?(only|fix(es)?)?\s+(pull requests|prs|changes|patches|contributions)\s+(are|will be)\s+(not accepted|closed|rejected|declined|discouraged)"
                   r"|(please )?(do not|don't)\s+(open|send|submit)\s+(pull requests|prs)\s+(that\s+)?(only|just|solely)?\s*(for|to fix|fix(ing)?)\s+(typos|spelling|whitespace|formatting)", re.I),
        "Does not accept pull requests that only change documentation, typos, comments or formatting."),
    "cla": (re.compile(r"contributor licen[sc]e agreement|\bsign(ed|ing)? (the|our|a) CLA\b|\bCLA (assistant|bot|guidelines)\b", re.I),
            "Requires a signed Contributor License Agreement before a pull request is reviewed."),
    "dco": (re.compile(r"developer certificate of origin|\bDCO\b|signed-off-by", re.I),
            "Commits must be signed off (DCO): commit with `git commit -s`."),
    "issue-first": (re.compile(r"(open|create|file|raise) an issue (first|before)|must (be linked to|reference|be associated with) an? (open |existing )?issue|(discuss|propose)[^.\n]{0,60}before (opening|submitting|sending|starting)", re.I),
                    "Wants an issue opened or the change discussed before a pull request."),
    "assignment": (re.compile(r"(do not|don't|please do not) ask (if you can work|to be assigned)|(wait|until) (to be|you are|you have been) assigned|only work on issues? (that are )?assigned to you|we do not assign issues", re.I),
                   "Has rules about issue assignment; read them before asking to be assigned."),
    "ai-policy": (re.compile(r"\b(AI|LLM|ChatGPT|Copilot|generative AI)[- ]?(generated|assisted|written|produced|authored)|use of (AI|LLMs?|generative AI|large language models)|AI (policy|tools|usage)", re.I),
                  "Has a written policy on AI-assisted contributions; read it and follow it."),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    out = os.path.expanduser(a.out)
    rules = {}
    for f in sorted(glob.glob(os.path.join(out, "cache", "*.json.gz"))):
        full = os.path.basename(f)[:-8].replace("__", "/", 1)
        try:
            files = json.load(gzip.open(f))["files"]
        except Exception:
            continue
        found = {}
        for path, text in files.items():
            if not GUIDE.search(path) or len(text) > 400_000:
                continue
            for key, (rx, _) in RULES.items():
                m = rx.search(text)
                if m and key not in found:
                    ln = text.count("\n", 0, m.start()) + 1
                    found[key] = {"path": path, "line": ln, "quote": re.sub(r"\s+", " ", text[max(0, m.start() - 80):m.end() + 120]).strip()}
        if found:
            rules[full] = found
    json.dump(rules, open(os.path.join(out, "rules.json"), "w"), indent=0)
    import collections
    print(len(rules), "repositories with rules;", collections.Counter(k for v in rules.values() for k in v).most_common())


if __name__ == "__main__":
    main()
