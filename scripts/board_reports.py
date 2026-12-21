#!/usr/bin/env python3
"""Download the final report of every GSoC project of a year.

The GSoC archive lists each finished project with a link to the
contributor's final report. Those reports usually say what was finished
and what is still pending, which is the raw material for board issues.

    python3 scripts/board_reports.py --year 2026 --out ~/oss-board-hunt/gsoc

Writes <out>/projects.json and one <out>/reports/<project id>.json per
project: {"id", "url", "source", "text"}; text is Markdown-like (headings
as "# ", list items as "- ", links as [text](href)). Nothing is executed.
GITHUB_TOKEN is read from the environment or .env.local and is only ever
sent to api.github.com.
"""
import argparse
import concurrent.futures as cf
import html.parser
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
ARCHIVE = "https://summerofcode.withgoogle.com/api/archive/programs/%s/projects/"
MAX_BYTES = 3_000_000


def token():
    t = os.environ.get("GITHUB_TOKEN")
    if t:
        return t
    env = pathlib.Path(__file__).resolve().parent.parent / ".env.local"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("GITHUB_TOKEN="):
                return line.split("=", 1)[1].strip().strip('"')
    return None


TOKEN = token()


def get(url, accept=None, timeout=40):
    headers = {"User-Agent": UA}
    if accept:
        headers["Accept"] = accept
    if TOKEN and urllib.parse.urlparse(url).netloc == "api.github.com":
        headers["Authorization"] = "Bearer " + TOKEN
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=timeout) as r:
        return r.read(MAX_BYTES), r.headers.get("Content-Type", ""), r.geturl()


class ToText(html.parser.HTMLParser):
    """HTML to a Markdown-like text that keeps headings, bullets and links."""

    SKIP = {"script", "style", "noscript", "svg", "nav", "footer", "header", "form", "template"}
    BLOCK = {"p", "div", "section", "article", "br", "tr", "ul", "ol", "table", "blockquote", "pre"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.skip, self.href = [], 0, None

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
        if self.skip:
            return
        if re.fullmatch(r"h[1-6]", tag):
            self.out.append("\n\n" + "#" * int(tag[1]) + " ")
        elif tag == "li":
            self.out.append("\n- ")
        elif tag in self.BLOCK:
            self.out.append("\n")
        elif tag == "a":
            self.href = dict(attrs).get("href")
            self.out.append("[")
        elif tag == "input" and dict(attrs).get("type") == "checkbox":
            self.out.append("[x] " if "checked" in dict(attrs) else "[ ] ")

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if tag == "a":
            self.out.append("](%s)" % (self.href or ""))
            self.href = None
        elif re.fullmatch(r"h[1-6]", tag) or tag in self.BLOCK or tag == "li":
            self.out.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.out.append(re.sub(r"\s+", " ", data))


def html_to_text(raw):
    p = ToText()
    try:
        p.feed(raw)
    except Exception:
        pass
    text = "".join(p.out)
    text = re.sub(r"\[\s*\]\([^)]*\)", "", text)
    text = re.sub(r"[ \t]+\n", "\n", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def decode(body):
    return body.decode("utf-8", "replace")


def api(path, accept="application/vnd.github+json"):
    body, _, _ = get("https://api.github.com" + path, accept)
    return body


def fetch(url):
    """Return (source, text) for one report link."""
    u = urllib.parse.urlparse(url)
    host, parts = u.netloc.lower(), [p for p in u.path.split("/") if p]
    if host == "gist.github.com" and parts:
        gist = json.loads(api("/gists/" + parts[-1]))
        files = sorted(gist.get("files", {}).values(), key=lambda f: -(f.get("size") or 0))
        chunks = []
        for f in files[:6]:
            content = f.get("content")
            if f.get("truncated") and f.get("raw_url"):
                content = decode(get(f["raw_url"])[0])
            if content and re.search(r"\.(md|markdown|txt|rst|org|adoc)$|^[^.]+$", f.get("filename", ""), re.I):
                chunks.append(content)
        return "gist", "\n\n".join(chunks)
    if host == "github.com" and len(parts) >= 2:
        owner, repo = parts[0], parts[1]
        if len(parts) >= 5 and parts[2] == "blob":
            raw = "https://raw.githubusercontent.com/%s/%s/%s" % (owner, repo, "/".join(parts[3:]))
            body, ctype, _ = get(raw)
            text = decode(body)
            return "github-file", html_to_text(text) if re.search(r"\.html?$", u.path, re.I) else text
        if len(parts) >= 4 and parts[2] in ("pull", "issues") and parts[3].isdigit():
            issue = json.loads(api("/repos/%s/%s/issues/%s" % (owner, repo, parts[3])))
            return "github-issue", "# %s\n\n%s" % (issue.get("title", ""), issue.get("body") or "")
        if len(parts) == 2 or parts[2] == "tree":
            path = "/repos/%s/%s/readme" % (owner, repo)
            if len(parts) > 4:
                path += "/" + "/".join(parts[4:])
            if len(parts) > 3:
                path += "?ref=" + urllib.parse.quote(parts[3])
            try:
                return "github-readme", decode(api(path, "application/vnd.github.raw"))
            except urllib.error.HTTPError:
                return "github-readme", decode(api("/repos/%s/%s/readme" % (owner, repo), "application/vnd.github.raw"))
    if host == "docs.google.com" and "document" in parts and "d" in parts:
        doc = parts[parts.index("d") + 1]
        body, _, _ = get("https://docs.google.com/document/d/%s/export?format=html" % doc)
        return "gdoc", html_to_text(decode(body))
    body, ctype, final = get(url)
    if "pdf" in ctype or body[:4] == b"%PDF":
        return "pdf", ""
    return "web", html_to_text(decode(body))


def work(project, outdir):
    dest = outdir / (project["id"] + ".json")
    if dest.exists():
        return "cached"
    url = (project.get("project_code_url") or "").strip()
    rec = {"id": project["id"], "url": url, "source": "", "text": "", "error": ""}
    if not url.startswith("http"):
        rec["error"] = "no link"
    else:
        for attempt in range(2):
            try:
                rec["source"], rec["text"] = fetch(url)
                rec["error"] = ""
                break
            except Exception as e:  # noqa: BLE001 - one bad link must not stop the run
                rec["error"] = "%s: %s" % (type(e).__name__, str(e)[:160])
    dest.write_text(json.dumps(rec))
    return "error" if rec["error"] else ("empty" if len(rec["text"]) < 300 else "ok")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--year", default="2026")
    ap.add_argument("--out", required=True)
    ap.add_argument("--workers", type=int, default=8)
    args = ap.parse_args()
    out = pathlib.Path(os.path.expanduser(args.out))
    (out / "reports").mkdir(parents=True, exist_ok=True)
    pj = out / "projects.json"
    if not pj.exists():
        pj.write_bytes(get(ARCHIVE % args.year)[0])
    projects = json.loads(pj.read_text())
    tally = {}
    with cf.ThreadPoolExecutor(args.workers) as ex:
        for i, res in enumerate(ex.map(lambda p: work(p, out / "reports"), projects), 1):
            tally[res] = tally.get(res, 0) + 1
            if i % 100 == 0:
                print(i, tally, file=sys.stderr, flush=True)
    print(len(projects), "projects", tally)


if __name__ == "__main__":
    main()
