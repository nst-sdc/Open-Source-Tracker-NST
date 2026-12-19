#!/usr/bin/env python3
"""Rebuild data/lfx-orgs.json: LFX Mentorship history per GitHub organisation.

Source: the LFX Mentorship site's own public programme list,
https://mentorship.linuxfoundation.org/api/programs?limit=100&offset=N (every
programme since 2020 with its foundation, terms, skills and repository). The
2019 programmes are not in it; those are kept from the file as it stands (they
came from the LFX Mentorship Metrics dump, EshaanAgg/LFXMM-Backend).

    python3 -I scripts/build-lfx-orgs.py --api [owner-types.tsv] [programs.json] [mentees.json]

Counts are real mentees per year (the site's public mentee directory,
https://mentorship.linuxfoundation.org/api/mentees, joined to the programme
list), so they compare with GSoC slots. A listing nobody was selected for
counts for nothing, and programmes LFX names "Unpaid" are left out. programs.json / mentees.json (optional): downloaded copies,
to rebuild without the network.

The earlier dump mode still works: build-lfx-orgs.py <backup.sql> [owner-types.tsv]

owner-types.tsv (optional): "<owner lower>\t<Type>\t<Login>" lines from the GitHub
API, so personal accounts are left out and logins keep GitHub's spelling.
"""
import collections, datetime, json, os, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'lfx-orgs.json')
GH = re.compile(r'^(?:https?://)?(?:www\.)?github\.com/([^/\s?#]+)')


def read_copy(lines, table):
    start = next(i for i, l in enumerate(lines) if l.startswith(f'COPY public.{table} '))
    rows = []
    for l in lines[start + 1:]:
        if l == '\\.':
            break
        rows.append([c.replace('\\n', ' ') for c in l.split('\t')])
    return rows


def pg_array(s):
    s = s.strip()
    if not s or s == '\\N' or s == '{}':
        return []
    return [x.strip().strip('"') for x in s[1:-1].split(',') if x.strip()]


def main(dump, types_path=None):
    lines = open(dump, encoding='utf-8').read().split('\n')
    orgs = {r[0]: r for r in read_copy(lines, 'parentorgs')}
    projects = read_copy(lines, 'projects')
    types = {}
    if types_path and os.path.exists(types_path):
        for l in open(types_path):
            parts = l.rstrip('\n').split('\t')
            if len(parts) >= 3:
                types[parts[0].lower()] = (parts[1], parts[2])
    by_login = {}
    skipped_users, skipped_hosts = set(), collections.Counter()
    for r in projects:
        _id, _lfxid, name, _industry, _desc, skills, year, term, repo, website, _amt, org_id = r[:12]
        m = GH.match(repo)
        if not m:
            skipped_hosts[re.sub(r'^https?://([^/]+).*$', r'\1', repo)] += 1
            continue
        owner = m.group(1)
        t = types.get(owner.lower())
        if t and t[0] != 'Organization':
            skipped_users.add(owner)
            continue
        login = t[1] if t else owner
        e = by_login.setdefault(login.lower(), {
            'login': login, 'orgs': [], 'logo': None, 'skills': collections.Counter(), 'projects': 0,
            'projectsByYear': collections.Counter(), 'termsByYear': collections.defaultdict(set), 'recent': [],
        })
        parent = orgs.get(org_id)
        if parent:
            if parent[1] not in e['orgs']:
                e['orgs'].append(parent[1])
            if not e['logo'] and parent[2] and parent[2] != '\\N':
                e['logo'] = parent[2]
        e['projects'] += 1
        e['projectsByYear'][year] += 1
        tn = int(re.sub(r'\D', '', term) or 0)
        if tn:
            e['termsByYear'][year].add(tn)
        for s in pg_array(skills):
            e['skills'][s.lower()] += 1
        e['recent'].append({'name': name, 'year': int(year), 'term': tn, 'repo': repo, 'lfx': parent[1] if parent else None})
    out = []
    for e in by_login.values():
        recent = sorted(e['recent'], key=lambda p: (p['year'], p['term']), reverse=True)[:8]
        years = sorted(int(y) for y in e['projectsByYear'])
        out.append({
            'login': e['login'], 'orgs': e['orgs'], 'logo': e['logo'],
            'skills': [s for s, _ in e['skills'].most_common(12)],
            'projects': e['projects'], 'years': years,
            'projectsByYear': {y: n for y, n in sorted(e['projectsByYear'].items())},
            'termsByYear': {y: sorted(t) for y, t in sorted(e['termsByYear'].items())},
            'recent': recent,
        })
    out.sort(key=lambda r: r['login'].lower())
    with open(OUT, 'w') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
        fh.write('\n')
    print(f'{len(out)} GitHub organisations, {sum(r["projects"] for r in out)} projects -> {OUT}')
    print('skipped personal accounts:', sorted(skipped_users))
    print('skipped non-GitHub repositories:', dict(skipped_hosts))


API = 'https://mentorship.linuxfoundation.org/api/programs?limit=100&offset=%d'


UNPAID = re.compile(r'\bun-?paid\b', re.I)
MENTEES = 'https://mentorship.linuxfoundation.org/api/mentees?limit=100&offset=%d'


def fetch_all(url):
    out, off = [], 0
    while True:
        for attempt in range(4):
            try:
                d = json.load(urllib.request.urlopen(urllib.request.Request(url % off, headers={'User-Agent': 'curl/8'}), timeout=60))
                break
            except Exception:  # noqa: BLE001 - retried, then raised
                if attempt == 3: raise
                time.sleep(3)
        out += d['data']; off += len(d['data'])
        if not d['data'] or off >= d['total']: return out


def term_of(program, joined):
    """The programme term a mentee joined: the one whose start is closest to
    the day they were accepted. Falls back to the join month when no term is near."""
    best = None
    for t in program.get('terms') or []:
        start = t.get('startsAt') or ''
        if not start: continue
        gap = abs((datetime.date.fromisoformat(start[:10]) - datetime.date.fromisoformat(joined[:10])).days)
        if best is None or gap < best[0]: best = (gap, start)
    # Terms listed far from the join date (old programmes re-listed later) say nothing.
    day = best[1] if best and best[0] <= 120 else joined
    month = int(day[5:7])
    return day[:4], 1 if month <= 5 else 2 if month <= 8 else 3


def main_api(types_path=None, programs_path=None, mentees_path=None):
    """Counts real mentees, not programme listings: a listing that was never
    filled is not a slot, and one listing reused over several terms can have
    many mentees. Source: the LFX Mentorship site's public mentee directory
    (https://mentorship.linuxfoundation.org/mentees) joined to its programmes."""
    programs = json.load(open(programs_path)) if programs_path else fetch_all(API)
    mentees = json.load(open(mentees_path)) if mentees_path else fetch_all(MENTEES)
    by_id = {p['id']: p for p in programs}
    types = {}
    if types_path and os.path.exists(types_path):
        for l in open(types_path):
            parts = l.rstrip('\n').split('\t')
            if len(parts) >= 3: types[parts[0].lower()] = (parts[1], parts[2])
    by_login, skipped_users, skipped_hosts, unknown, unpaid = {}, set(), collections.Counter(), 0, 0
    seen_programs = collections.defaultdict(set)

    for m in mentees:
        p = by_id.get((m.get('program') or {}).get('id'))
        if not p or not m.get('joinedAt'):
            unknown += 1; continue
        # Programmes LFX names "Unpaid" (Magma Core, Linux kernel bug fixing, ...) take dozens of
        # volunteers at once; they are not stipend slots, so they would swamp the comparison.
        if UNPAID.search(p['name']):
            unpaid += 1; continue
        repo = p.get('repositoryUrl') or ''
        g = GH.match(repo)
        if not g:
            skipped_hosts[re.sub(r'^https?://([^/]+).*$', r'\1', repo) or '(none)'] += 1
            continue
        owner = g.group(1)
        t = types.get(owner.lower())
        if t and t[0] == 'User':
            skipped_users.add(owner); continue
        login = t[1] if t else owner
        e = by_login.setdefault(login.lower(), {
            'login': login, 'orgs': [], 'logo': None, 'skills': collections.Counter(), 'projects': 0,
            'projectsByYear': collections.Counter(), 'termsByYear': collections.defaultdict(set), 'recent': {},
            'slotsByTerm': collections.Counter(),
        })
        # "CNCF - Kyverno: Policy Decision Log (2026 Term 3)" is Kyverno's; otherwise the foundation's name.
        pm = re.match(r'^[^-:]{2,30} - ([^:]{2,60}):', p['name'])
        parent = pm.group(1).strip() if pm else (p.get('foundation') or {}).get('name')
        if parent and parent not in e['orgs']: e['orgs'].append(parent)
        if not e['logo'] and p.get('logoUrl'): e['logo'] = p['logoUrl']
        year, term = term_of(p, m['joinedAt'])
        e['projects'] += 1; e['projectsByYear'][year] += 1; e['termsByYear'][year].add(term)
        e['slotsByTerm'][f'{year}-{term}'] += 1
        if p['id'] not in seen_programs[login.lower()]:
            seen_programs[login.lower()].add(p['id'])
            for s in p.get('skills') or []: e['skills'][s.lower()] += 1
        key = (p['id'], year, term)
        r = e['recent'].setdefault(key, {'name': p['name'], 'year': int(year), 'term': term, 'repo': repo, 'lfx': parent, 'mentees': 0})
        r['mentees'] += 1
    out = []
    for e in by_login.values():
        out.append({
            'login': e['login'], 'orgs': e['orgs'], 'logo': e['logo'],
            'skills': [s for s, _ in e['skills'].most_common(12)],
            'projects': e['projects'], 'years': sorted(int(y) for y in e['projectsByYear']),
            'projectsByYear': {y: n for y, n in sorted(e['projectsByYear'].items())},
            'termsByYear': {y: sorted(t) for y, t in sorted(e['termsByYear'].items())},
            'slotsByTerm': dict(sorted(e['slotsByTerm'].items())),
            'recent': sorted(e['recent'].values(), key=lambda r: (r['year'], r['term']), reverse=True)[:8],
        })
    out.sort(key=lambda r: r['login'].lower())
    with open(OUT, 'w') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
        fh.write('\n')
    per_year = collections.Counter()
    for r in out:
        for y, n in r['projectsByYear'].items(): per_year[y] += n
    print(f'{len(mentees)} mentees, {len(programs)} programmes -> {len(out)} GitHub organisations, {sum(r["projects"] for r in out)} mentees -> {OUT}')
    print('mentees by year:', dict(sorted(per_year.items())))
    print('mentees without a programme or date:', unknown)
    print('mentees in unpaid programmes (left out):', unpaid)
    print('skipped personal accounts:', sorted(skipped_users))
    print('skipped non-GitHub repositories:', dict(skipped_hosts))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    if sys.argv[1] == '--api':
        main_api(*sys.argv[2:5])
        sys.exit(0)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
