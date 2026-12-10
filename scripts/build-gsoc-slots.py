#!/usr/bin/env python3
"""Slots per year for GSoC organisations, their repositories and (for umbrellas) their sub-organisations.

Reads   the GSoC Ideas Archive's scores file (web/data/scores.json of saiudayagiri/gsoc-ideas-archive,
        built there by scripts/build_scores.py from the official project lists 2020-2026)
Writes  data/gsoc-slots.json

    python3 scripts/build-gsoc-slots.py ~/gsoc-ideas-archive/web/data/scores.json

A slot is one accepted project. Sub-organisations are not recorded by GSoC: every project of an
umbrella was placed by reading its title, abstract and code link, so those rows are judgements.
The file keeps only the per-year counts; averages and ranks are computed where they are shown.
"""
import json, os, sys

src = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/gsoc-ideas-archive/web/data/scores.json')
s = json.load(open(src))
orgs = {slug: {'years': r['years'], 'repos': []} for slug, r in s['orgs'].items()}
# Each organisation's repositories count its own projects only (a repository that served two
# organisations has a row in each), so the rows never add up to more than the organisation ran.
for slug, rows in s['org_repos'].items():
    if slug in orgs: orgs[slug]['repos'] = [{'name': r['repo'], 'years': r['years']} for r in rows]
for slug, u in s.get('suborgs', {}).items():
    # A sub-organisation's row names a repository only when its projects clearly ran in one (the archive decides).
    orgs[slug]['subs'] = {'rows': [{'name': r['name'], 'years': r['years'], **({'repo': r['repo']} if r.get('repo') else {})} for r in u['rows']],
                          'unplaced': u['unplaced'], 'uncertain': u['low'], 'notes': u.get('notes') or ''}
# An organisation "works in one repository" when at least half its projects were tied to a repository and
# four in five of those went to the same one. Umbrellas never qualify: their projects are spread by design.
for slug, o in orgs.items():
    if 'subs' in o or not o['repos']: continue
    total, located = sum(o['years']), sum(sum(r['years']) for r in o['repos'])
    top = max(o['repos'], key=lambda r: sum(r['years'])); n = sum(top['years'])
    # The repository most of its located projects ran in, as a cross-check on any other guess at its main repository.
    if located >= 3: o['busiestRepo'] = top['name']
    if n >= 3 and located <= total and located >= 0.5 * total and n >= 0.8 * located: o['mainRepo'] = top['name']
out = {'years': s['meta']['years'], 'builtAt': s['meta']['built_at'], 'orgs': dict(sorted(orgs.items()))}
dst = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'gsoc-slots.json')
json.dump(out, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(orgs), 'organisations,', sum(len(o['repos']) for o in orgs.values()), 'repositories,',
      sum(len(o['subs']['rows']) for o in orgs.values() if 'subs' in o), 'sub-organisations in', sum('subs' in o for o in orgs.values()), 'umbrellas,', sum('repo' in r for o in orgs.values() if 'subs' in o for r in o['subs']['rows']), 'of them with one clear repository,', sum('mainRepo' in o for o in orgs.values()), 'one-repository organisations ->', dst, os.path.getsize(dst), 'bytes')
