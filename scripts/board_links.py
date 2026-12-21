#!/usr/bin/env python3
"""Step 3 of the issue-board dataset: find dead external links.

Reads the links collected by scripts/board_scan.py and requests each one.
A link counts as dead only when the server answers 404 or 410 twice, with a
browser User-Agent, on a GET; timeouts, 403s, 429s and DNS trouble are
ignored, since they say nothing certain. Writes <out>/dead-links.json.

    python3 scripts/board_links.py --out /tmp/hunt
"""
import argparse, glob, json, os, re, ssl, time, urllib.request, urllib.error, concurrent.futures, collections

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
SKIP_HOST = re.compile(r"(^|\.)(localhost|example\.(com|org|net)|linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|medium\.com|npmjs\.com|reddit\.com|stackoverflow\.com|doi\.org|web\.archive\.org|t\.me|discord\.(gg|com)|slack\.com|127\.0\.0\.1|0\.0\.0\.0|yourdomain\.\w+|domain\.\w+)$", re.I)
CTX = ssl.create_default_context()


def status(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,*/*;q=0.8", "Accept-Language": "en"})
    try:
        with urllib.request.urlopen(req, timeout=20, context=CTX) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return 0


def check(url):
    s = status(url)
    if s in (404, 410):
        time.sleep(2)
        s2 = status(url)
        return url, s if s2 == s else 0
    return url, s


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); ap.add_argument("--per-repo", type=int, default=60)
    a = ap.parse_args()
    by_url = collections.defaultdict(list)
    for f in glob.glob(os.path.join(a.out, "findings", "*.json")):
        d = json.load(open(f))
        seen = set()
        for l in d["links"]:
            u = l["url"].split("#")[0]
            host = re.sub(r"^https?://([^/:?]+).*", r"\1", u)
            if u in seen or len(seen) >= a.per_repo or SKIP_HOST.search(host) or "{" in u or "<" in u or "$" in u or "*" in u or re.search(r"/(edit|new|compare|blob/(main|master)/\.\.)", u) or not re.match(r"https?://[\w.-]+\.[a-z]{2,}(/|$)", u, re.I):
                continue
            seen.add(u)
            by_url[u].append({"repo": d["repo"], **l})
    urls = sorted(by_url)
    print(len(urls), "urls", flush=True)
    dead = []
    with concurrent.futures.ThreadPoolExecutor(24) as ex:
        for i, (u, s) in enumerate(ex.map(check, urls), 1):
            if s in (404, 410):
                dead += [{"status": s, **x} for x in by_url[u]]
            if i % 500 == 0:
                print(i, len(dead), flush=True)
    json.dump(dead, open(os.path.join(a.out, "dead-links.json"), "w"), indent=1)
    print("dead:", len(dead))


main()
