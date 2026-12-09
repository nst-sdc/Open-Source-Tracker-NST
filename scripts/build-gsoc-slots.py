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
for r in s['repos']:
    if r['org'] in orgs: orgs[r['org']]['repos'].append({'name': r['repo'], 'years': r['years']})
for slug, u in s.get('suborgs', {}).items():
    orgs[slug]['subs'] = {'rows': [{'name': r['name'], 'years': r['years']} for r in u['rows']],
                          'unplaced': u['unplaced'], 'uncertain': u['low'], 'notes': u.get('notes') or ''}
out = {'years': s['meta']['years'], 'builtAt': s['meta']['built_at'], 'orgs': dict(sorted(orgs.items()))}
dst = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'gsoc-slots.json')
json.dump(out, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(orgs), 'organisations,', sum(len(o['repos']) for o in orgs.values()), 'repositories,',
      sum(len(o['subs']['rows']) for o in orgs.values() if 'subs' in o), 'sub-organisations in', sum('subs' in o for o in orgs.values()), 'umbrellas ->', dst, os.path.getsize(dst), 'bytes')
