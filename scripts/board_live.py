#!/usr/bin/env python3
"""Turn what a headless browser measured on the live sites into board issues.

Input: <out>/live/targets.json and <out>/live/pages/<id>.json written by the
crawler (<out>/live/crawl.js, run inside the Playwright Docker image).
Output: scripts/board_live_issues.json, merged by scripts/board_build.py.

Every issue written here was measured on the live page, carries that page's
address (`liveUrl`) and the steps to see it again (`repro`). An issue is only
kept when it can be tied to a repository a student can send a pull request
to: the site's own repository, or one where the offending text was found.

    python3 scripts/board_live.py --out ~/oss-board-hunt            # build issues
    python3 scripts/board_live.py --out ~/oss-board-hunt --links    # check links first (slow)
"""
import argparse
import collections
import concurrent.futures as cf
import gzip
import importlib.util
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
TODAY = "2026-12-02"
HOVER_DAY = "2026-12-05"

spec = importlib.util.spec_from_file_location("board_scan", os.path.join(ROOT, "scripts", "board_scan.py"))
scan = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scan)

BIRD_CLASS = re.compile(r"(?<![\w-])(fa-twitter|fa-twitter-square|fa-square-twitter|bi-twitter|icon-twitter|twitter-icon|mdi-twitter|ti-twitter|ion-social-twitter|ri-twitter-(fill|line)|socicon-twitter|icon-social-twitter|fa-brands-twitter)(?![\w-])")
X_CLASS = re.compile(r"x-twitter|twitter-x|icon-x\b|\bx-icon")
COPY = re.compile(r"(?:©|\(c\)|copyright)\s*(?:©|\(c\))?\s*(?:(?:19|20)\d\d\s*[-–—]\s*)?((?:19|20)\d\d)(?!\s*[-–—]\s*(?:present|now|today|\d))", re.I)
NO_CHECK = re.compile(r"(^|\.)(linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|t\.me|web\.archive\.org|doi\.org|localhost|example\.(com|org)|npmjs\.com|medium\.com|reddit\.com|stackoverflow\.com|youtube\.com|vimeo\.com)$", re.I)


def status_of(url):
    """404/410 only counts when two tries with a browser User-Agent agree."""
    codes = []
    for _ in range(2):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,*/*"})
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.status
        except urllib.error.HTTPError as e:
            codes.append(e.code)
        except Exception:
            return 0
    return codes[0] if len(set(codes)) == 1 else 0


def check_links(live):
    targets = json.load(open(os.path.join(live, "targets.json")))
    want = {}
    for t in targets:
        f = os.path.join(live, "pages", "%d.json" % t["id"])
        if not os.path.exists(f):
            continue
        rec = json.load(open(f))
        pages = [p for p in rec["pages"] if p.get("links")]
        if not pages:
            continue
        host = urllib.parse.urlparse(pages[0]["final"]).netloc
        inner, outer = [], []
        for p in pages:
            for h in p["links"]:
                u = urllib.parse.urlparse(h)
                if NO_CHECK.search(u.netloc) or len(h) > 300:
                    continue
                (inner if u.netloc == host else outer).append(h)
        for h in list(dict.fromkeys(inner))[:70] + list(dict.fromkeys(outer))[:40]:
            want[h] = None
    done_path = os.path.join(live, "links.json")
    done = json.load(open(done_path)) if os.path.exists(done_path) else {}
    todo = [h for h in want if h not in done]
    print(len(want), "links,", len(todo), "to check", flush=True)
    with cf.ThreadPoolExecutor(48) as ex:
        for i, (h, code) in enumerate(zip(todo, ex.map(status_of, todo)), 1):
            done[h] = code
            if i % 2000 == 0:
                print(i, flush=True)
                json.dump(done, open(done_path, "w"))
    json.dump(done, open(done_path, "w"))
    print("dead:", sum(1 for c in done.values() if c in (404, 410)))


class Source:
    """Lazy access to the cached text of each repository."""

    def __init__(self, cache):
        self.cache, self.mem = cache, {}

    def files(self, full):
        if full not in self.mem:
            f = os.path.join(self.cache, full.replace("/", "__") + ".json.gz")
            try:
                self.mem[full] = json.load(gzip.open(f))["files"]
            except Exception:
                self.mem[full] = {}
            if len(self.mem) > 40:
                self.mem.pop(next(iter(self.mem)))
        return self.mem[full]

    def find(self, repos, needle, pathre=None):
        """First (repo, path, line, text) whose file contains needle."""
        if not needle or len(needle) < 4:
            return None
        for full in repos:
            for path, text in self.files(full).items():
                if pathre and not pathre.search(path):
                    continue
                if scan.VENDORED.search(path):
                    continue
                pos = text.find(needle)
                if pos >= 0:
                    ln = text.count("\n", 0, pos) + 1
                    return full, path, ln, text.split("\n")[ln - 1].strip()[:240]
        return None


WEBFILE = re.compile(r"\.(html?|md|mdx|markdown|rst|njk|liquid|erb|haml|pug|jsx?|tsx?|vue|svelte|astro|ya?ml|toml|json|php|twig|j2|jinja2?|tmpl|hbs|mustache|adoc|ipynb|py|rb|txt|css|scss)$", re.I)
DOCFILE = re.compile(r"\.(html?|md|mdx|markdown|rst|njk|liquid|erb|pug|jsx?|tsx?|vue|svelte|astro|ya?ml|toml|json|adoc|txt|po)$", re.I)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--links", action="store_true")
    a = ap.parse_args()
    out = os.path.expanduser(a.out)
    live = os.path.join(out, "live")
    if a.links:
        return check_links(live)
    targets = json.load(open(os.path.join(live, "targets.json")))
    known = json.load(open(os.path.join(out, "repos.json")))
    sha = {"%s/%s" % (r["owner"], r["repo"]): r["sha"] for r in known}
    org_repos = collections.defaultdict(list)
    for r in sorted(known, key=lambda r: r["kind"] != "site"):
        org_repos[r["org"]].append("%s/%s" % (r["owner"], r["repo"]))
    links = json.load(open(os.path.join(live, "links.json"))) if os.path.exists(os.path.join(live, "links.json")) else {}
    hover = json.load(open(os.path.join(live, "hover.json"))) if os.path.exists(os.path.join(live, "hover.json")) else {}
    eyes_path = os.path.join(ROOT, "scripts", "board_live_eyes.json")
    eyes = json.load(open(eyes_path)) if os.path.exists(eyes_path) else {}
    src = Source(os.path.join(out, "cache"))
    issues, stats, review = [], collections.Counter(), []
    seen_site = set()

    for t in targets:
        f = os.path.join(live, "pages", "%d.json" % t["id"])
        if not os.path.exists(f):
            continue
        rec = json.load(open(f))
        pages = [p for p in rec["pages"] if p.get("status") == 200 and "text" in p]
        if not pages:
            stats["site did not load"] += 1
            continue
        home = pages[0]
        home_url = home["final"]
        host = urllib.parse.urlparse(home["final"]).netloc
        if (host, urllib.parse.urlparse(home["final"]).path.rstrip("/")) in seen_site:
            continue
        seen_site.add((host, urllib.parse.urlparse(home["final"]).path.rstrip("/")))
        # where a pull request could go: the site's repository first, then the
        # repositories whose homepage this is, then the organisation's others
        cands = list(dict.fromkeys(([t["siteRepo"]] if t["siteRepo"] else []) + t["repos"] + org_repos[t["org"]]))
        near_cands = list(dict.fromkeys(([t["siteRepo"]] if t["siteRepo"] else []) + t["repos"]))
        # A repository "owns" the site only when a sentence from the live home
        # page is found in its files, or the address is its GitHub Pages one.
        # Without that, an issue needs its own match in the source to be kept.
        own = None
        lines = [l.strip() for l in home["text"].split("\n") if 45 <= len(l.strip()) <= 160 and not re.search(r"[©{}<>|]|cookie", l)]
        for full in near_cands:
            o, n = full.lower().split("/")
            path = urllib.parse.urlparse(home["final"]).path.lower()
            if host.lower() == o + ".github.io" and (n == host.lower() or path.startswith("/" + n + "/") or path == "/" + n):
                own = full
                break
            if sum(1 for l in lines[:12] if src.find([full], l[:42], DOCFILE)) >= 2:
                own = full
                break
        pages = [p for p in pages if urllib.parse.urlparse(p["final"]).netloc == host]
        def emit(kind, title, difficulty, labels, why, fix, repro, live_url, evid, needle=None, pathre=WEBFILE, need_source=False, count=None, near=False):
            hit = src.find(([own] if own else []) if near else cands, needle, pathre) if needle else None
            repo = own if near else (hit[0] if hit else own)
            if not repo or (need_source and not hit):
                stats["dropped: no repository for " + kind] += 1
                return
            evidence = [{"path": e[0], "line": 0, "text": e[1][:240], "url": e[2]} for e in evid[:5]]
            if hit:
                evidence.append({"path": hit[1], "line": hit[2], "text": hit[3]})
            issues.append({"org": t["org"], "orgName": t["orgName"], "repo": repo, "sha": sha.get(repo, "HEAD"), "kind": kind, "title": title,
                           "difficulty": difficulty, "labels": labels, "why": why, "fix": fix + ("" if hit else " The source file was not located automatically: search the repository for the text quoted above."),
                           "evidence": evidence, "count": count or len(evid), "proof": "live", "liveUrl": live_url, "repro": repro, "host": host})

        short = lambda u: re.sub(r"^https?://", "", u)[:90]
        seen_on = "Seen on the live site on %s in desktop Chromium. " % TODAY

        # 1. images with no alt attribute
        rows = [(p, i) for p in pages for i in p["imgNoAlt"]]
        uniq = list({i["src"]: (p, i) for p, i in rows}.values())
        if uniq:
            p0 = max(pages, key=lambda p: len(p["imgNoAlt"]))
            base = os.path.basename(urllib.parse.urlparse(uniq[0][1]["src"]).path)
            emit("img-alt", "%d image%s on %s ha%s no alt text" % (len(uniq), "" if len(uniq) == 1 else "s", host, "s" if len(uniq) == 1 else "ve"), "easy", ["a11y", "ui"],
                 seen_on + "These images are rendered with no `alt` attribute at all, so a screen reader announces the file name or nothing. Decorative images need `alt=\"\"`; meaningful ones need a short description.",
                 "Find the template or Markdown that renders each image and add an `alt`: a short description of what the image shows, or an empty `alt=\"\"` when it is pure decoration. Do not write \"image of\" or repeat nearby text.",
                 "1. Open %s\n2. Open DevTools (F12) → Console and run: document.querySelectorAll('img:not([alt])')\n3. It lists the images below; hover one in the Elements panel to see it on the page." % p0["final"],
                 p0["final"], [("%s (%s)" % (short(p["final"]), i["where"]), i["html"], p["final"]) for p, i in uniq], needle=base if len(base) > 5 else None, near=True)

        # 2-4. document-level tags on the home page
        if not (home.get("lang") or "").strip():
            emit("html-lang", "%s does not declare its language (`<html>` has no `lang`)" % host, "easy", ["a11y"],
                 seen_on + "The page's `<html>` element has no `lang` attribute, so screen readers guess the pronunciation and browsers cannot offer translation reliably (WCAG 3.1.1).",
                 "Add `lang=\"en\"` (or the site's real language) to the `<html>` tag in the base layout or the site generator's config, then rebuild and check the rendered page.",
                 "1. Open %s\n2. Open DevTools (F12) → Console and run: document.documentElement.lang\n3. It prints an empty string." % home["final"],
                 home["final"], [(short(home["final"]), "document.documentElement.lang → \"\"", home["final"])], needle="<html", pathre=re.compile(r"\.(html?|njk|liquid|erb|pug|jsx?|tsx?|vue|astro|php|twig|j2|hbs|tmpl)$", re.I), near=True)
        if not home.get("viewport"):
            emit("viewport", "%s has no viewport meta tag, so phones show a zoomed-out desktop page" % host, "easy", ["ui", "responsive"],
                 seen_on + "There is no `<meta name=\"viewport\">`, so mobile browsers lay the page out about 980px wide and shrink it; the text is unreadable without zooming.",
                 "Add `<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` to the `<head>` of the base layout. Then check the page at 375px wide: adding the tag can expose fixed widths that need a small CSS fix in the same pull request.",
                 "1. Open %s\n2. Open DevTools (F12) → Console and run: document.querySelector('meta[name=viewport]')\n3. It prints null. Switch on the device toolbar (Ctrl+Shift+M) at 375px to see the shrunken page." % home["final"],
                 home["final"], [(short(home["final"]), "document.querySelector('meta[name=viewport]') → null", home["final"])], needle="<head", pathre=re.compile(r"\.(html?|njk|liquid|erb|pug|php|twig|j2|hbs|tmpl)$", re.I), near=True)
        if home.get("description", 0) < 1 and own and own == t["siteRepo"]:
            emit("meta-description", "%s home page has no meta description for search results and link previews" % host, "easy", ["seo"],
                 seen_on + "The home page has no `<meta name=\"description\">`, so search engines and chat apps show an arbitrary snippet of page text when the site is shared.",
                 "Add a one or two sentence description (under about 160 characters) in the base layout or the generator's site config. Reuse the project's own tagline rather than inventing marketing copy.",
                 "1. Open %s\n2. Open DevTools (F12) → Console and run: document.querySelector('meta[name=description]')\n3. It prints null (or an element with empty content)." % home["final"],
                 home["final"], [(short(home["final"]), "document.querySelector('meta[name=description]') → null", home["final"])])

        # 5-6. files the page asks for that come back 404
        bad = {}
        for p in pages:
            for b in p.get("bad404", []):
                bad.setdefault(b["url"], (p, b["type"]))
            for i in p.get("imgBroken", []):
                bad.setdefault(i["src"], (p, "image"))
        bad = {u: v for u, v in bad.items() if u.startswith("http") and status_of(u) in (404, 410)}
        for kind, types, noun in (("broken-image", ("image",), "image"), ("missing-asset", ("stylesheet", "script", "font"), "file")):
            sel = [(u, v) for u, v in bad.items() if v[1] in types]
            if not sel:
                continue
            u0, (p0, _) = sel[0]
            base = os.path.basename(urllib.parse.urlparse(u0).path)
            emit(kind, "%s %s on %s fail%s to load (404)" % (len(sel) if len(sel) > 1 else "An" if noun == "image" else "A", noun + ("s" if len(sel) > 1 else ""), host, "" if len(sel) > 1 else "s"),
                 "easy" if kind == "broken-image" else "medium", ["bug", "ui"],
                 seen_on + "The page requests %s that the server answers with 404 Not Found (re-checked on %s), so %s." % ("these files" if len(sel) > 1 else "a file", TODAY, "visitors see a broken image" if kind == "broken-image" else "part of the page's styling or behaviour is silently missing"),
                 "Find where the path is written (search the repository for the file name). Either the file was moved or renamed and the reference was not updated, or it was never committed. Point the reference at the real file, or restore the file; do not just delete the tag unless the content is obsolete.",
                 "1. Open %s\n2. Open DevTools (F12) → Network, tick \"Disable cache\" and reload\n3. Filter by status 404: %s is requested and fails." % (p0["final"], base or u0),
                 p0["final"], [(short(p["final"]), "404 " + u, p["final"]) for u, (p, _) in sel], needle=base if len(base) > 5 else None, near=True)

        # 7. links that lead to a 404
        dead_in, dead_out = [], []
        for p in pages:
            for h in p["links"]:
                if links.get(h) in (404, 410) and not re.search(r"localhost|127\.0\.0\.1|0\.0\.0\.0", h):
                    (dead_in if urllib.parse.urlparse(h).netloc == host else dead_out).append((p, h))
        for group, label in ((dead_in, "its own pages"), (dead_out, "other sites")):
            group = list({h: (p, h) for p, h in group}.values())
            if not group:
                continue
            p0, h0 = group[0]
            path = urllib.parse.urlparse(h0).path
            needle = h0 if label == "other sites" else (path.rstrip("/").rsplit("/", 1)[-1] or None)
            emit("dead-link", ("%d links on %s to %s return 404" % (len(group), host, label)) if len(group) > 1 else "A link on %s leads to a 404 page: %s" % (host, short(h0)), "easy", ["docs", "bug"],
                 seen_on + "These links are on the live page and the address they point to answers 404 Not Found (requested twice on %s)." % TODAY,
                 "Open each link yourself first. Find where the content moved (the site's own search, or web.archive.org for the last good copy) and update the link; if the content is gone for good, link the closest current page or remove the sentence. Do not swap in a link you have not opened.",
                 "1. Open %s\n2. Find the link to %s (Ctrl+F in the Elements panel for the address) and click it\n3. The destination shows a 404 page." % (p0["final"], h0),
                 p0["final"], [(short(p["final"]), "404 " + h, p["final"]) for p, h in group], needle=needle, pathre=DOCFILE, need_source=label == "other sites" and not own, near=label != "other sites")

        # 8. Twitter bird icon
        for i, tw in enumerate(home.get("twitter", [])):
            verdict = eyes.get("%d_tw%d" % (t["id"], i))
            by_class = bool(BIRD_CLASS.search(tw["cls"])) and not X_CLASS.search(tw["cls"])
            if tw.get("shot") and verdict is None:
                review.append({"key": "%d_tw%d" % (t["id"], i), "host": host, "cls": tw["cls"], "byClass": by_class})
            if verdict == "bird" or (by_class and verdict is None):
                m = BIRD_CLASS.search(tw["cls"])
                emit("twitter-icon", "%s still shows the old Twitter bird icon (%s)" % (host, tw["where"]), "easy", ["ui"],
                     seen_on + "The %s social link renders the retired Twitter bird logo. Twitter became X in 2023; the bird now looks out of date next to the other icons." % tw["where"],
                     "Find the template or config that renders this social link (search the repository for `twitter`). Swap the icon for the X one from the same icon set (`fa-x-twitter` needs Font Awesome 6.4.2+, `bi-twitter-x` in Bootstrap Icons; where the set has no X glyph, inline an SVG), rename the label/aria-label to X and point the link at x.com. Build the site locally and attach before/after screenshots.",
                     "1. Open %s\n2. Scroll to the %s and look at the social icons\n3. The link to %s shows the blue-bird Twitter logo, not the X logo." % (home["final"], tw["where"], tw["href"]),
                     home["final"], [("%s (%s)" % (short(home["final"]), tw["where"]), tw["html"], home["final"])], needle=m.group(1) if m else "twitter", near=True)
                break

        # 9. stale copyright year in the footer
        foot = home.get("footer") or home["text"][-500:]
        years = [(int(m.group(1)), m.group(0)) for m in COPY.finditer(foot)]
        if years and max(y for y, _ in years) <= 2024 and max(y for y, _ in years) >= 2005 and own:
            y, quote = max(years)
            emit("stale-copyright", "Footer on %s still says %s" % (host, re.sub(r"\s+", " ", quote).strip()), "easy", ["ui", "chore"],
                 seen_on + "The footer's copyright line ends in %d. A stale year makes an active project look abandoned." % y,
                 "Find the footer template or site config holding the year. Prefer generating it at build time (for example `{{ site.time | date: '%Y' }}` in Jekyll, `{{ now.Year }}` in Hugo, `new Date().getFullYear()` in JS) over typing the new year by hand, so it never goes stale again. If the project deliberately pins the year of first publication, leave it and release the issue.",
                 "1. Open %s\n2. Scroll to the bottom of the page\n3. The footer reads \"%s\"." % (home["final"], re.sub(r"\s+", " ", quote).strip()),
                 home["final"], [(short(home["final"]) + " (footer)", foot[max(0, foot.find(quote) - 40):foot.find(quote) + 120], home["final"])], needle=str(y), pathre=re.compile(r"(footer|_config|config|layout|base|default|site|docusaurus|mkdocs|conf)[\w.-]*\.(html?|njk|liquid|ya?ml|toml|jsx?|tsx?|json|py|vue|astro|erb|pug)$", re.I))

        # 10. spelling mistakes in the visible text
        typos = {}
        for p in pages:
            for m in scan.TYPO_RE.finditer(p["text"]):
                w = m.group(1)
                if w.lower() in scan.TYPOS and w not in typos:
                    s = p["text"]
                    typos[w] = (p, s[max(0, m.start() - 60):m.end() + 60].replace("\n", " "), re.split(r"[\n*_`\[\]()<>|]", s[m.start():m.end() + 22])[0].rsplit(" ", 1)[0])
        for w, (p, ctx, phrase) in list(typos.items())[:2]:
            emit("typos", "Spelling mistake on %s: \"%s\" should be \"%s\"" % (host, w, scan.TYPOS[w.lower()]), "easy", ["docs"],
                 seen_on + "The visible page text contains \"%s\"; the correct spelling is \"%s\"." % (w, scan.TYPOS[w.lower()]),
                 "Fix the word in the source file quoted below, and search the repository for the same misspelling so one pull request fixes every occurrence. Leave code identifiers and quoted third-party text alone.",
                 "1. Open %s\n2. Press Ctrl+F and search for: %s\n3. The browser highlights the misspelt word on the page." % (p["final"], w),
                 p["final"], [(short(p["final"]), "…" + ctx + "…", p["final"])], needle=phrase if len(phrase) > len(w) + 3 else None, pathre=DOCFILE, need_source=True)

        # 11. placeholder text left on a page
        for p in pages:
            m = re.search(r"lorem ipsum dolor", p["text"], re.I)
            if m:
                emit("lorem", "Placeholder \"Lorem ipsum\" text is visible on %s" % host, "easy", ["docs", "ui"],
                     seen_on + "A published page still shows template filler text instead of real content.",
                     "Find the page or template that holds the filler. Replace it with real content taken from the project's README or docs, or remove the unfinished section if there is nothing to say yet.",
                     "1. Open %s\n2. Press Ctrl+F and search for: lorem ipsum\n3. The filler text is highlighted." % p["final"],
                     p["final"], [(short(p["final"]), p["text"][max(0, m.start() - 40):m.end() + 100].replace("\n", " "), p["final"])], needle="orem ipsum dolor", need_source=True)
                break

        # 12. sideways scrolling on a phone
        mob = home.get("mobile") or {}
        if mob.get("scrollW", 0) > mob.get("innerW", 375) + 16 and mob.get("offenders") and home.get("viewport"):
            key = "%d_mobile" % t["id"]
            if eyes.get(key) is None:
                review.append({"key": key, "host": host, "cls": json.dumps(mob["offenders"][:2]), "byClass": False})
            if eyes.get(key) == "overflow":
                off = mob["offenders"][0]
                emit("mobile-overflow", "%s scrolls sideways on a phone (%dpx of content in a 375px screen)" % (host, mob["scrollW"]), "medium", ["ui", "responsive"],
                     "Seen on the live site on %s in Chromium at 375×800. The page is %dpx wide inside a 375px viewport, so it scrolls horizontally and content is cut off. The first element sticking out is `%s` (right edge at %dpx)." % (TODAY, mob["scrollW"], off["sel"], off["right"]),
                     "Find the element that is wider than the screen (the selector above is the first one). The usual causes are a fixed `width`/`min-width`, a long unbroken string, a wide table or `pre`, or negative margins. Fix it with `max-width: 100%`, wrapping, or `overflow-x: auto` on that element, not `overflow-x: hidden` on `body`, which only hides the content.",
                     "1. Open %s\n2. Open DevTools (F12), switch on the device toolbar (Ctrl+Shift+M) and set the width to 375\n3. Reload and drag the page sideways: it scrolls horizontally. In the Console, document.documentElement.scrollWidth prints %d." % (home["final"], mob["scrollW"]),
                     home["final"], [(short(home["final"]) + " (375px wide)", "%s — right edge at %dpx, viewport 375px" % (off["sel"], off["right"]), home["final"])], needle=(off["sel"].split(".")[1] if "." in off["sel"] and len(off["sel"].split(".")[1]) > 5 else None), pathre=WEBFILE)

        # 13. icon links and buttons with no name for screen readers
        rows = [(p, i) for p in pages[:2] for i in p.get("linkNoName", []) + p.get("buttonNoName", [])]
        uniq = list({i["html"]: (p, i) for p, i in rows}.values())
        if len(uniq) >= 2 and own:
            p0 = uniq[0][0]
            emit("a11y-name", "%d links or buttons on %s have no accessible name" % (len(uniq), host), "medium", ["a11y", "ui"],
                 seen_on + "These controls contain only an icon or image and have no text, `aria-label` or `title`, so a screen reader announces just \"link\" or \"button\" and keyboard users cannot tell where they go (WCAG 4.1.2, 2.4.4).",
                 "For each control, add an `aria-label` that says what it does or where it goes (for example `aria-label=\"GitHub\"`), or give the inner image a real `alt`. Keep the visible design unchanged.",
                 "1. Open %s\n2. Open DevTools (F12) → Elements and search (Ctrl+F) for the HTML quoted below\n3. In the Accessibility pane, the element's computed Name is empty." % p0["final"],
                 p0["final"], [("%s (%s)" % (short(p["final"]), i["where"]), i["html"], p["final"]) for p, i in uniq], needle=None)

        # 14. social icons that do not react to the mouse the same way
        for gi, group in enumerate((hover.get(str(t["id"])) or {}).get("groups", [])):
            react = [g for g in group if g["pixelChanged"]]
            if not react or len(react) == len(group):
                continue
            key = "%d_hover%d" % (t["id"], gi)
            if eyes.get(key) is None:
                review.append({"key": key, "host": host, "cls": ",".join("%d_%d" % (t["id"], g["i"]) for g in group), "byClass": False})
            if eyes.get(key) != "inconsistent":
                continue
            name = lambda g: re.sub(r"^www\.", "", urllib.parse.urlparse(g["href"]).netloc) or g["href"][:30]
            still = [g for g in group if not g["pixelChanged"]]
            where = group[0]["where"]
            emit("hover-inconsistent", "Social icons in the %s of %s react differently on hover (%d of %d change, the rest do nothing)" % (where, host, len(react), len(group)), "easy", ["ui"],
                 "Seen on the live site on %s in desktop Chromium by moving the mouse over each icon and comparing screenshots. In the same row, %s visibly change%s on hover while %s stay%s exactly the same, so the row feels half-finished." % (
                     HOVER_DAY, ", ".join(name(g) for g in react), "s" if len(react) == 1 else "", ", ".join(name(g) for g in still), "s" if len(still) == 1 else ""),
                 "Open the stylesheet that styles this icon row and find the `:hover` rule that only some icons match (often a rule written for one icon font or one class, while the other icons are images or inline SVGs that the rule cannot recolour). Give every icon in the row the same hover and keyboard-focus effect, using the site's existing accent colour. Check `:focus-visible` too, and attach a before/after screen recording.",
                 "1. Open %s\n2. Scroll to the %s and find the row of social icons\n3. Move the mouse slowly over each icon: %s change%s, %s do%s not." % (
                     home_url, where, ", ".join(name(g) for g in react), "s" if len(react) == 1 else "", ", ".join(name(g) for g in still), "es" if len(still) == 1 else ""),
                 home_url, [("%s (%s) — %s" % (short(home_url), where, "changes on hover" if g["pixelChanged"] else "no change on hover"), g["html"], home_url) for g in group], near=True)

    dest = os.path.join(ROOT, "scripts", "board_live_issues.json")
    json.dump(issues, open(dest, "w"), ensure_ascii=False, indent=1)
    json.dump(review, open(os.path.join(live, "review.json"), "w"), indent=0)
    print(len(issues), "live issues,", len({i["org"] for i in issues}), "orgs,", len({i["repo"] for i in issues}), "repos,", len({i["host"] for i in issues}), "sites")
    print(collections.Counter(i["kind"] for i in issues).most_common())
    print("with source line:", sum(1 for i in issues if any(e["line"] for e in i["evidence"])))
    print(dict(stats))
    print(len(review), "screenshots waiting for an eye check")


if __name__ == "__main__":
    main()
