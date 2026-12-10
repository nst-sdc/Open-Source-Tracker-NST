#!/usr/bin/env python3
"""Languages of each sub-organisation's repository, as GitHub measures them (bytes of code).

Reads   data/gsoc-slots.json: the sub-organisation rows that name one repository
Writes  data/suborg-languages.json: {builtAt, repos: {"owner/name": {repo, languages: [[name, percent], ...]}}}

    GITHUB_TOKEN=... python3 scripts/build-suborg-languages.py

Only a repository GitHub returns language data for is written; a repository that has gone, or is a
mirror with no language data, is left out, and the page then shows no languages for that sub-organisation.
The shares are of that one repository, never of the whole account.
"""
import datetime, json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP, BATCH = 12, 40


def ask(query, token):
    req = urllib.request.Request('https://api.github.com/graphql', json.dumps({'query': query}).encode(),
                                 {'Authorization': 'bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': 'suborg-languages'})
    return json.load(urllib.request.urlopen(req, timeout=60))


def shares(edges):
    """[(name, bytes)] -> [[name, percent to one decimal]], most bytes first, at most KEEP."""
    total = sum(b for _, b in edges)
    rows = sorted(edges, key=lambda e: -e[1])[:KEEP]
    return [[n, round(b * 1000 / total) / 10] for n, b in rows if b] if total else []


def main():
    token = os.environ.get('GITHUB_TOKEN')
    if not token: sys.exit('GITHUB_TOKEN is not set')
    slots = json.load(open(os.path.join(ROOT, 'data', 'gsoc-slots.json')))
    repos = sorted({r['repo'] for o in slots['orgs'].values() if 'subs' in o for r in o['subs']['rows'] if r.get('repo')})
    out, gone = {}, []
    for i in range(0, len(repos), BATCH):
        part = repos[i:i + BATCH]
        q = 'query {' + ' '.join(
            f'r{j}: repository(owner: {json.dumps(r.split("/")[0])}, name: {json.dumps(r.split("/")[1])}) '
            '{ nameWithOwner languages(first: 30, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name } } } }'
            for j, r in enumerate(part)) + '}'
        data = ask(q, token).get('data') or {}
        for j, r in enumerate(part):
            node = data.get(f'r{j}')
            langs = shares([(e['node']['name'], e['size']) for e in (node or {}).get('languages', {}).get('edges', [])])
            if langs: out[r] = {'repo': node['nameWithOwner'], 'languages': langs}
            else: gone.append(r)
    dst = os.path.join(ROOT, 'data', 'suborg-languages.json')
    json.dump({'builtAt': datetime.date.today().isoformat(), 'repos': out}, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'of', len(repos), 'repositories measured ->', dst)
    if gone: print('no language data:', ', '.join(gone))


if __name__ == '__main__':
    main()
