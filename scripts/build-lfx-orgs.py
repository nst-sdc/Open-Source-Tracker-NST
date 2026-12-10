#!/usr/bin/env python3
"""Rebuild data/lfx-orgs.json: LFX Mentorship history per GitHub organisation.

Source: the LFX Mentorship site's own public programme list,
https://mentorship.linuxfoundation.org/api/programs?limit=100&offset=N (every
programme since 2020 with its foundation, terms, skills and repository). The
2019 programmes are not in it; those are kept from the file as it stands (they
came from the LFX Mentorship Metrics dump, EshaanAgg/LFXMM-Backend).

    python3 -I scripts/build-lfx-orgs.py --api [owner-types.tsv] [programs.json]

programs.json (optional): the downloaded list, to rebuild without the network.
A programme counts once for each year it ran in, however many terms (full and
part time) it offered that year. Terms that have not started are left out.

The earlier dump mode still works: build-lfx-orgs.py <backup.sql> [owner-types.tsv]

owner-types.tsv (optional): "<owner lower>\t<Type>\t<Login>" lines from the GitHub
API, so personal accounts are left out and logins keep GitHub's spelling.
"""
import collections, datetime, json, os, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'lfx-orgs.json')
GH = re.compile(r'^https?://(?:www\.)?github\.com/([^/\s?#]+)')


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


def fetch_programs():
    out, off = [], 0
    while True:
        for attempt in range(4):
            try:
                d = json.load(urllib.request.urlopen(urllib.request.Request(API % off, headers={'User-Agent': 'curl/8'}), timeout=60))
                break
            except Exception as e:  # noqa: BLE001 - retried, then raised
                if attempt == 3: raise
                time.sleep(3)
        out += d['data']; off += len(d['data'])
        if not d['data'] or off >= d['total']: return out


def main_api(types_path=None, programs_path=None):
    programs = json.load(open(programs_path)) if programs_path else fetch_programs()
    types = {}
    if types_path and os.path.exists(types_path):
        for l in open(types_path):
            parts = l.rstrip('\n').split('\t')
            if len(parts) >= 3: types[parts[0].lower()] = (parts[1], parts[2])
    today = datetime.date.today().isoformat()
    by_login, skipped_users, skipped_hosts, future = {}, set(), collections.Counter(), 0

    def entry(login):
        return by_login.setdefault(login.lower(), {
            'login': login, 'orgs': [], 'logo': None, 'skills': collections.Counter(), 'projects': 0,
            'projectsByYear': collections.Counter(), 'termsByYear': collections.defaultdict(set), 'recent': [],
        })

    for p in programs:
        repo = p.get('repositoryUrl') or ''
        m = GH.match(repo)
        if not m:
            skipped_hosts[re.sub(r'^https?://([^/]+).*$', r'\1', repo) or '(none)'] += 1
            continue
        owner = m.group(1)
        t = types.get(owner.lower())
        if t and t[0] == 'User':
            skipped_users.add(owner); continue
        # "CNCF - Kyverno: Policy Decision Log (2026 Term 3)" is Kyverno's; otherwise the foundation's name.
        pm = re.match(r'^[^-:]{2,30} - ([^:]{2,60}):', p['name'])
        parent = pm.group(1).strip() if pm else (p.get('foundation') or {}).get('name')
        terms_by_year = collections.defaultdict(set)
        for term in p.get('terms') or []:
            start = term.get('startsAt') or ''
            if not start: continue
            if start > today: future += 1; continue
            month = int(start[5:7])
            terms_by_year[start[:4]].add(1 if month <= 5 else 2 if month <= 8 else 3)
        if not terms_by_year: continue
        e = entry(t[1] if t else owner)
        if parent and parent not in e['orgs']: e['orgs'].append(parent)
        if not e['logo'] and p.get('logoUrl'): e['logo'] = p['logoUrl']
        for s in p.get('skills') or []: e['skills'][s.lower()] += 1
        for year, terms in terms_by_year.items():
            e['projects'] += 1; e['projectsByYear'][year] += 1; e['termsByYear'][year] |= terms
            e['recent'].append({'name': p['name'], 'year': int(year), 'term': min(terms), 'repo': repo, 'lfx': parent})
    # 2019 is older than the site's list: keep what the file already has for it.
    for old in (json.load(open(OUT)) if os.path.exists(OUT) else []):
        n = old['projectsByYear'].get('2019')
        if not n: continue
        e = entry(old['login'])
        e['projects'] += n; e['projectsByYear']['2019'] += n
        e['termsByYear']['2019'] |= set(old['termsByYear'].get('2019', []))
        e['recent'] += [r for r in old['recent'] if r['year'] == 2019]
        for o in old['orgs']:
            if o not in e['orgs']: e['orgs'].append(o)
        e['logo'] = e['logo'] or old.get('logo')
        if not e['skills']: e['skills'].update({s: 1 for s in old['skills']})
    out = []
    for e in by_login.values():
        out.append({
            'login': e['login'], 'orgs': e['orgs'], 'logo': e['logo'],
            'skills': [s for s, _ in e['skills'].most_common(12)],
            'projects': e['projects'], 'years': sorted(int(y) for y in e['projectsByYear']),
            'projectsByYear': {y: n for y, n in sorted(e['projectsByYear'].items())},
            'termsByYear': {y: sorted(t) for y, t in sorted(e['termsByYear'].items())},
            'recent': sorted(e['recent'], key=lambda r: (r['year'], r['term']), reverse=True)[:8],
        })
    out.sort(key=lambda r: r['login'].lower())
    with open(OUT, 'w') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
        fh.write('\n')
    per_year = collections.Counter()
    for r in out:
        for y, n in r['projectsByYear'].items(): per_year[y] += n
    print(f'{len(programs)} programmes -> {len(out)} GitHub organisations, {sum(r["projects"] for r in out)} projects -> {OUT}')
    print('projects by year:', dict(sorted(per_year.items())))
    print('terms not started yet (left out):', future)
    print('skipped personal accounts:', sorted(skipped_users))
    print('skipped non-GitHub repositories:', dict(skipped_hosts))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    if sys.argv[1] == '--api':
        main_api(*sys.argv[2:4])
        sys.exit(0)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
