#!/usr/bin/env python3
"""Languages of each repository in the slot tables, as GitHub measures them (bytes of code).

Reads   data/gsoc-slots.json: every repository row, and the sub-organisation rows that name one repository
Writes  data/repo-languages.json: {builtAt, repos: {"owner/name": {repo, languages: [[name, percent], ...]}}}

    GITHUB_TOKEN=... python3 scripts/build-repo-languages.py

Only a repository GitHub returns language data for is written; a repository that has gone, or is a
mirror with no language data, is left out, and the page then shows no languages for it.
The shares are of that one repository, never of the whole account. Languages under 1% are dropped.
"""
import datetime, json, os, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP, BATCH = 8, 40


def ask(query, token):
    req = urllib.request.Request('https://api.github.com/graphql', json.dumps({'query': query}).encode(),
                                 {'Authorization': 'bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': 'repo-languages'})
    return json.load(urllib.request.urlopen(req, timeout=60))


def shares(edges):
    """[(name, bytes)] -> [[name, percent to one decimal]], most bytes first, at most KEEP."""
    total = sum(b for _, b in edges)
    rows = sorted(edges, key=lambda e: -e[1])[:KEEP]
    return [[n, round(b * 1000 / total) / 10] for n, b in rows if b * 100 >= total] if total else []


def main():
    token = os.environ.get('GITHUB_TOKEN')
    if not token: sys.exit('GITHUB_TOKEN is not set')
    slots = json.load(open(os.path.join(ROOT, 'data', 'gsoc-slots.json')))
    repos = {r['repo'].lower() for o in slots['orgs'].values() if 'subs' in o for r in o['subs']['rows'] if r.get('repo')}
    repos = sorted(repos | {r['name'].lower() for o in slots['orgs'].values() for r in o['repos']})
    out, gone = {}, []
    for i in range(0, len(repos), BATCH):
        part = repos[i:i + BATCH]
        q = 'query {' + ' '.join(
            f'r{j}: repository(owner: {json.dumps(r.split("/")[0])}, name: {json.dumps(r.split("/")[1])}) '
            '{ nameWithOwner languages(first: 30, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name } } } }'
            for j, r in enumerate(part)) + '}'
        for attempt in range(3):
            try: data = ask(q, token).get('data') or {}; break
            except Exception as e:
                if attempt == 2: raise
                time.sleep(5)
        for j, r in enumerate(part):
            node = data.get(f'r{j}')
            langs = shares([(e['node']['name'], e['size']) for e in (node or {}).get('languages', {}).get('edges', [])])
            if langs: out[r] = {'repo': node['nameWithOwner'], 'languages': langs}
            else: gone.append(r)
    dst = os.path.join(ROOT, 'data', 'repo-languages.json')
    json.dump({'builtAt': datetime.date.today().isoformat(), 'repos': out}, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'of', len(repos), 'repositories measured ->', dst)
    if gone: print('no language data:', ', '.join(gone))


if __name__ == '__main__':
    main()
