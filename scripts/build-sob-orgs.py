#!/usr/bin/env python3
"""Rebuild data/sob-orgs.json: Summer of Bitcoin projects per organisation and year.

Source: the programme's own past-year pages, https://www.summerofbitcoin.org/program-details/<year>/...
(2021-2025), which list every funded student project with its organisation and links, and state the
year's totals ("In 2025, Summer of Bitcoin funded 66 student projects for 32 ... organizations").
The pages are a client-rendered Softr app: render each in a browser, load every item, and save the
list records as <dir>/cdp_<year>.json ({"headings": [...], "items": [{"fields": {"Project", "Link", ...}}]}).

    python3 -I scripts/build-sob-orgs.py <dir>
    python3 -I scripts/build-sob-orgs.py --remap   # only re-apply REMAP and ORGS_2026 to the built file

2026: the results post gives the totals (50 contributors, 26 organisations) but the per-organisation
list of accepted projects was not readable when this was written, so 2026 has totals only.

An organisation is tied to a GitHub organisation only through LOGIN below, and a name is put there
only when that account appears in the organisation's own project links on those pages. Projects kept
under a personal account (Padawan Wallet, lampo, ...) and names with no usable link stay unmapped and
are reported in the file, so the totals can still be checked.
"""
import collections, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'sob-orgs.json')
YEARS = range(2021, 2026)
PAGES = {2021: 'recb5dFNrRPnjHrWy', 2022: 'recPLKAWw1UFZb7Sl', 2023: 'reckGTBbHuT6Amdhk', 2024: 'rectcEvzVdwHh7gwb', 2025: 'recAe9uPotfR3ofxL'}
# From the results post, summerofbitcoin.org blog "Summer of Bitcoin 2026: announcing the next generation of bitcoin builders".
TOTALS_ONLY = {2026: {'projects': 50, 'orgs': 26}}
# Organisation name on the pages (lower-case) -> GitHub organisation seen in its project links.
LOGIN = {
    'bitcoin core': 'bitcoin', 'bitcoin-core': 'bitcoin', 'bcoin': 'bcoin-org', 'ldk': 'lightningdevkit', 'bitcoin dev kit': 'bitcoindevkit', 'bdk': 'bitcoindevkit',
    'lnd': 'lightningnetwork', 'alby': 'getAlby', 'galoy': 'GaloyMoney', 'fedimint': 'fedimint', 'braidpool': 'braidpool', 'seedsigner': 'SeedSigner',
    'specter desktop': 'cryptoadvance', 'caravan': 'caravan-bitcoin', 'coinswap': 'citadel-tech', 'rust miniscript': 'rust-bitcoin', 'hexawallet': 'bithyve',
    'bitcoin tribe': 'bithyve', 'robosats': 'RoboSats', 'blockcore': 'block-core', 'angor': 'block-core', 'zeus': 'ZeusLN', 'jam': 'joinmarket-webui',
    'cypherock': 'Cypherock', 'libsecp256k1': 'bitcoin-core', 'breez': 'breez', 'eye of satoshi': 'talaia-labs', 'the eye of satoshi': 'talaia-labs',
    'floresta': 'vinteumorg', 'core lightning': 'ElementsProject', 'core-lightning': 'ElementsProject', 'lightning-network': 'ElementsProject',
    'shopstr': 'shopstr-eng', 'demand': 'demand-open-source', 'electrum wallet': 'spesmilo', 'rtl': 'Ride-The-Lightning', 'revault': 'revault',
    'eclair': 'ACINQ', 'stratumv2': 'stratum-mining', 'here comes bitcoin': 'BitcoinDesign', 'pyasic': 'UpstreamData', 'bitcoin-s': 'bitcoin-s',
    'btcpayserver & nbxplorer': 'btcpayserver', 'esplora block explorer': 'Blockstream', 'ledger bitcoin app': 'LedgerHQ', 'node-lightning': 'altangent',
    'cryptoanarchy debian': 'debian-cryptoanarchy', 'ark': 'arkade-os',
}


# Project names the pages do not tie to a GitHub organisation through their links (they mostly link
# students' forks), mapped to the project's own GitHub organisation: each was checked to be an
# Organization account that hosts that project (19 Dec 2026). Applied by --remap to the built file.
REMAP = {
    'utreexo': 'utreexo', 'bitcoin design': 'BitcoinDesign', 'bitcoin-design': 'BitcoinDesign',
    'bitcoin dev project': 'bitcoin-dev-project', 'bitcoin-fuzz': 'bitcoinfuzz', 'bitcoin-keeper': 'bithyve',
    'bitcoin-tribe': 'bithyve', 'bitcoinjs': 'bitcoinjs', 'chatbtc': 'bitcoinsearch', 'formstr': 'formstr-hq',
    'joinmarket': 'JoinMarket-Org', 'libbitcoin': 'libbitcoin', 'mempool.space': 'mempool',
    'saving satoshi': 'saving-satoshi', 'stratum mining': 'stratum-mining', 'vls': 'lightning-signer',
    'nostr components': 'nostr-components',
}
# 2026: the results post names the 26 organisations but not how many students each took, so these get
# the year without a count. Kern, smite, Nostream, Stable Channels and strfry have no GitHub organisation.
ORGS_2026 = [
    'asmap', 'bitcoindevkit', 'bitcoin', 'BitcoinDesign', 'bitcoinfuzz', 'braidpool', 'citadel-tech', 'ContextVM',
    'bitcoinppl', 'demand-open-source', 'fedimint', 'vinteumorg', 'coracle-social', 'formstr-hq', 'joinmarket-webui',
    'selfcustody', 'MostroP2P', 'nostr-components', 'SeedSigner', 'shopstr-eng', 'lightning-signer',
]


def remap():
    d = json.load(open(OUT))
    by = {o['login'].lower(): o for o in d['orgs']}
    def org(login):
        return by.setdefault(login.lower(), {'login': login, 'names': [], 'projects': 0, 'years': [], 'projectsByYear': {}})
    keep = []
    for u in d['unmapped']:
        login = REMAP.get(u['name'].lower())
        if not login: keep.append(u); continue
        o = org(login)
        if u['name'] not in o['names']: o['names'].append(u['name'])
        for y, n in u['projectsByYear'].items():
            o['projectsByYear'][y] = o['projectsByYear'].get(y, 0) + n
    for login in ORGS_2026:
        o = org(login)
        if 2026 not in o['years']: o['years'].append(2026)
    for o in by.values():
        o['projectsByYear'] = dict(sorted(o['projectsByYear'].items()))
        o['projects'] = sum(o['projectsByYear'].values())
        o['years'] = sorted(set(o['years']) | {int(y) for y in o['projectsByYear']})
    d['orgs'] = sorted(by.values(), key=lambda o: o['login'].lower()); d['unmapped'] = keep
    with open(OUT, 'w') as fh:
        json.dump(d, fh, ensure_ascii=False, indent=1); fh.write('\n')
    print(len(d['orgs']), 'organisations;', sum(o['projects'] for o in d['orgs']), 'projects on GitHub organisations;',
          sum(sum(u['projectsByYear'].values()) for u in keep), 'still unmapped;', sum(1 for o in d['orgs'] if 2026 in o['years']), 'in 2026')


def main(src):
    val = lambda f, k: ' '.join(x['v'] for x in f.get(k, []))
    by_login, unmapped, totals = {}, collections.defaultdict(collections.Counter), {}
    for y in YEARS:
        d = json.load(open(os.path.join(src, f'cdp_{y}.json')))
        m = re.search(r'funded (\d+) student projects for (\d+) ', d['headings'][1])
        listed = collections.Counter(val(it['fields'], 'Project').strip() for it in d['items'])
        totals[str(y)] = {'projects': int(m.group(1)), 'orgs': int(m.group(2)), 'listed': sum(listed.values()),
                          'source': f'https://www.summerofbitcoin.org/program-details/{y}/r/{PAGES[y]}'}
        for name, n in listed.items():
            login = LOGIN.get(name.lower())
            if not login: unmapped[name][str(y)] += n; continue
            # the mapping must rest on the page: the account is in this organisation's project links
            links = ' '.join(val(it['fields'], 'Link') for yy in YEARS for it in json.load(open(os.path.join(src, f'cdp_{yy}.json')))['items']
                             if LOGIN.get(val(it['fields'], 'Project').strip().lower()) == login).lower()
            assert f'github.com/{login.lower()}/' in links, f'{name}: {login} is not in its project links'
            e = by_login.setdefault(login.lower(), {'login': login, 'names': [], 'projectsByYear': collections.Counter()})
            if name not in e['names']: e['names'].append(name)
            e['projectsByYear'][str(y)] += n
    for y, t in TOTALS_ONLY.items(): totals[str(y)] = {**t, 'listed': None, 'source': 'https://blog.summerofbitcoin.org/'}
    orgs = [{'login': e['login'], 'names': e['names'], 'projects': sum(e['projectsByYear'].values()),
             'years': sorted(int(y) for y in e['projectsByYear']), 'projectsByYear': dict(sorted(e['projectsByYear'].items()))}
            for e in sorted(by_login.values(), key=lambda e: e['login'].lower())]
    out = {'totals': totals, 'orgs': orgs,
           'unmapped': [{'name': n, 'projectsByYear': dict(sorted(c.items()))} for n, c in sorted(unmapped.items(), key=lambda x: x[0].lower())]}
    with open(OUT, 'w') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1); fh.write('\n')
    for y in YEARS:
        mapped = sum(o['projectsByYear'].get(str(y), 0) for o in orgs)
        print(y, totals[str(y)], '| on GitHub organisations:', mapped, 'projects,', sum(1 for o in orgs if y in o['years']), 'organisations')
    print(len(orgs), 'GitHub organisations,', len(out['unmapped']), 'names unmapped ->', OUT)


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    if sys.argv[1] == '--remap': remap()
    else:
        main(sys.argv[1]); remap()
