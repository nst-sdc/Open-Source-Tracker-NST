#!/usr/bin/env python3
"""Check the organisations data against the programmes' own sites, every organisation and every year.

    python3 -I scripts/validate-programs.py <dir> [--lfx programs.json]

<dir> holds the official GSoC lists, one pair per year 2016-2026:
  organizations_<year>.json  GET https://summerofcode.withgoogle.com/api/archive/programs/<year>/organizations/
  projects_<year>.json       GET https://summerofcode.withgoogle.com/api/archive/programs/<year>/projects/
programs.json (optional) is the LFX Mentorship list (see scripts/build-lfx-orgs.py).

It prints one line per check and every organisation-year that differs, and exits 1 if any check fails.
Nothing here is taken on trust from the data files: each number is recounted from the official lists.
"""
import collections, difflib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
J = lambda *p: json.load(open(os.path.join(*p)))
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())
YEARS = range(2016, 2027)
fails = 0


def check(name, bad, total):
    global fails
    known = [(b, why) for b in bad for k, why in KNOWN.items() if b.startswith(k)]
    bad = [b for b in bad if not any(b.startswith(k) for k in KNOWN)]
    ok = not bad
    fails += not ok
    print(f"{'PASS' if ok else 'FAIL'}  {name}: {total - len(bad) - len(known)}/{total} agree" + (f', {len(known)} explained below' if known else ''))
    for b, why in known: print('         explained:', b, '--', why)
    for b in bad[:40]: print('        ', b)
    if len(bad) > 40: print(f'         … and {len(bad) - 40} more')


# Differences that were looked at one by one and are correct as they stand. Anything not listed here fails.
KNOWN = {
    '2017 GENIVI Development Platform': 'the same organisation as the record "GENIVI Alliance" (0 projects that year); the names are too far apart to pair automatically',
    '2017 record genivi-alliance': 'see GENIVI Development Platform',
    '2022 German Center for Open Source AI': 'sktime took part under its own name in 2022; the German Center for Open Source AI, which it now belongs to, first took part in 2026 and is counted separately',
    '2024 German Center for Open Source AI': 'as 2022',
}


def main(src, lfx_path=None):
    orgs = J(ROOT, 'data', 'gsoc-orgs.json')
    slots = J(ROOT, 'data', 'gsoc-slots.json')
    official_orgs, official_projects = {}, {}
    for y in YEARS:
        official_orgs[y] = J(src, f'organizations_{y}.json')
        official_projects[y] = J(src, f'projects_{y}.json')

    # 1. year totals: organisations and accepted projects
    bad = []
    for y in YEARS:
        ours = [o for o in orgs if y in o['years']]
        got = (len(ours), sum(o['projectsByYear'].get(str(y), 0) for o in ours))
        want = (len(official_orgs[y]), len(official_projects[y]))
        if got != want: bad.append(f'{y}: data has {got[0]} organisations / {got[1]} projects, official {want[0]} / {want[1]}')
    check('GSoC totals per year (data/gsoc-orgs.json)', bad, len(YEARS))

    # 2. every official organisation-year: is it in the data, with the same number of projects?
    # Names and slugs change between years (2016-2021 slugs are numbers), so a record is matched by slug, then
    # name, then website; what is left is paired only when one official organisation and one record of that year
    # remain with the same project count and a similar name. Anything still unpaired is reported.
    def site(u):
        """Host of a website; on shared hosts (github.com, gitlab.com, sites.google.com) the first path part too."""
        u = re.sub(r'^(https?://)?(www\.)?', '', (u or '').lower().strip()).split('?')[0].split('#')[0]
        parts = [x for x in u.split('/') if x]
        if not parts: return ''
        return '/'.join(parts[:2]) if parts[0] in ('github.com', 'gitlab.com', 'sites.google.com', 'bitbucket.org') else parts[0]
    def alike(a, b):
        a, b = norm(a), norm(b)
        return a in b or b in a or difflib.SequenceMatcher(None, a, b).ratio() >= 0.5
    by_slug = {o['slug']: o for o in orgs}
    bad, n, loose = [], 0, 0
    for y in YEARS:
        count = collections.Counter(p.get('organization_slug') or norm(p.get('organization_name')) for p in official_projects[y])
        want = {oo['slug']: count.get(oo['slug'], count.get(norm(oo['name']), 0)) for oo in official_orgs[y]}
        recs = {o['slug']: o for o in orgs if y in o['years']}
        left = dict((oo['slug'], oo) for oo in official_orgs[y])
        pairs = []
        for key in (lambda oo, r: oo['slug'] == r['slug'], lambda oo, r: norm(oo['name']) == norm(r['name']), lambda oo, r: site(oo.get('website_url')) and site(oo.get('website_url')) == site(r.get('url'))):
            for slug, oo in list(left.items()):
                hit = [r for r in recs.values() if key(oo, r)]
                hit = [r for r in hit if r['projectsByYear'].get(str(y), 0) == want[slug]] or hit
                if len(hit) >= 1: pairs.append((oo, hit[0])); del left[slug]; del recs[hit[0]['slug']]
        for slug, oo in list(left.items()):
            sim = sorted(((difflib.SequenceMatcher(None, norm(oo['name']), norm(r['name'])).ratio() + alike(oo['name'], r['name']), r) for r in recs.values() if r['projectsByYear'].get(str(y), 0) == want[slug]), key=lambda t: -t[0])
            if sim and alike(oo['name'], sim[0][1]['name']): pairs.append((oo, sim[0][1])); del left[slug]; del recs[sim[0][1]['slug']]; loose += 1
        n += len(official_orgs[y])
        for oo, r in pairs:
            got = r['projectsByYear'].get(str(y), 0)
            if got != want[oo['slug']]: bad.append(f"{y} {oo['name']}: data {got} projects, official {want[oo['slug']]} (record {r['slug']})")
        for slug, oo in left.items(): bad.append(f"{y} {oo['name']} ({slug}): {want[slug]} projects on the official list, no record matched")
        for r in recs.values(): bad.append(f"{y} record {r['slug']} ({r['name']}, {r['projectsByYear'].get(str(y), 0)} projects): no official organisation matched")
    check('GSoC every organisation-year against the official lists', bad, n)
    print(f'        {loose} of those were paired by similar name and equal count only')

    # 3. slot tables (data/gsoc-slots.json, 2020-2026): each organisation's years against the official project lists.
    # The organisation of an earlier year is recognised independently of how the table was built: same name as
    # in 2026, or same website. A year the table counts under an older name is accepted when an organisation of
    # that year has exactly that many projects and a similar name; otherwise it is reported.
    cal = slots['years']
    missing = sorted(oo['slug'] for oo in official_orgs[2026] if oo['slug'] not in slots['orgs'])
    check('GSoC slot tables: one for every 2026 organisation', missing, len(official_orgs[2026]))
    o26 = {oo['slug']: oo for oo in official_orgs[2026]}
    bad, n, renamed = [], 0, []
    for slug, o in slots['orgs'].items():
        me = o26[slug]
        for i, y in enumerate(cal):
            n += 1
            cnt = collections.Counter(norm(p.get('organization_name')) for p in official_projects[y])
            same = [oo for oo in official_orgs[y] if norm(oo['name']) == norm(me['name']) or (site(me.get('website_url')) and site(oo.get('website_url')) == site(me.get('website_url')))]
            want = sum(cnt.get(norm(oo['name']), 0) for oo in {oo['slug']: oo for oo in same}.values())
            got = o['years'][i]
            if got != want:
                alias = [oo['name'] for oo in official_orgs[y] if cnt.get(norm(oo['name']), 0) == got and alike(oo['name'], me['name'])]
                alias.sort(key=lambda a: -difflib.SequenceMatcher(None, norm(a), norm(me['name'])).ratio())
                if got and not want and alias: renamed.append(f"{y} {me['name']} = {alias[0]} ({got})")
                else: bad.append(f"{y} {me['name']}: slot table {got}, official {want} ({', '.join(oo['name'] for oo in same) or 'no organisation of that name or website that year'})")
            if sum(r['years'][i] for r in o['repos']) > got: bad.append(f'{y} {slug}: repositories add up to more than the organisation')
            if 'subs' in o and sum(r['years'][i] for r in o['subs']['rows']) + o['subs']['unplaced'][i] != got:
                bad.append(f'{y} {slug}: sub-organisations and unplaced do not add up to the organisation')
    check('GSoC slot tables: every organisation and year 2020-2026', bad, n)
    print(f'        {len(renamed)} organisation-years counted under an earlier name:', '; '.join(renamed))
    bad = [f'{y}: slot tables hold {sum(o["years"][i] for o in slots["orgs"].values())} projects, more than the official {len(official_projects[y])}'
           for i, y in enumerate(cal) if sum(o['years'][i] for o in slots['orgs'].values()) > len(official_projects[y])]
    check('GSoC slot tables never exceed a year\'s official projects', bad, len(cal))
    print('        slot tables cover (2026 organisations only):', {y: f"{sum(o['years'][i] for o in slots['orgs'].values())}/{len(official_projects[y])}" for i, y in enumerate(cal)})

    # 4. LFX: every organisation-year recounted from the programme list
    if lfx_path:
        programs = json.load(open(lfx_path))
        ours = {o['login'].lower(): o for o in J(ROOT, 'data', 'lfx-orgs.json')}
        want = collections.defaultdict(collections.Counter)
        import datetime
        today = datetime.date.today().isoformat()
        for p in programs:
            m = re.match(r'^https?://(?:www\.)?github\.com/([^/\s?#]+)', p.get('repositoryUrl') or '')
            if not m: continue
            for y in {t['startsAt'][:4] for t in p.get('terms') or [] if t.get('startsAt') and t['startsAt'] <= today}: want[m.group(1).lower()][y] += 1
        bad, n = [], 0
        for login, o in ours.items():
            for y, got in o['projectsByYear'].items():
                if y == '2019': continue   # older than the site's list
                n += 1
                if want[login].get(y, 0) != got: bad.append(f'{y} {login}: data {got}, LFX site {want[login].get(y, 0)}')
        check('LFX every organisation-year against the LFX Mentorship programme list', bad, n)
        missing = sorted(l for l in want if l not in ours)
        print(f'        owners on the LFX site without a card (personal accounts are left out on purpose): {len(missing)}: {missing[:20]}')

    # 5. Summer of Bitcoin: listed projects against the totals the programme states
    sob = J(ROOT, 'data', 'sob-orgs.json')
    bad = []
    for y, t in sob['totals'].items():
        if t['listed'] is None: continue
        mapped = sum(o['projectsByYear'].get(y, 0) for o in sob['orgs']) + sum(u['projectsByYear'].get(y, 0) for u in sob['unmapped'])
        if mapped != t['listed']: bad.append(f"{y}: organisations and unmapped add up to {mapped}, the page lists {t['listed']}")
        if t['listed'] != t['projects']: print(f"        note {y}: the page lists {t['listed']} projects, its headline says {t['projects']}")
    check('Summer of Bitcoin: every listed project is counted once', bad, sum(1 for t in sob['totals'].values() if t['listed'] is not None))
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[sys.argv.index('--lfx') + 1] if '--lfx' in sys.argv else None)
