#!/usr/bin/env python3
"""Step 2 of the issue-board dataset: scan each repository for real problems.

Reads <out>/repos.json (scripts/board_repos.py), streams each repository's
tarball from codeload.github.com at the recorded commit (nothing is written
to disk or executed), runs the detectors below and writes one JSON file of
findings per repository under <out>/findings/. Every finding carries the
file, line and text it was raised on, so a student (and a maintainer) can
open the exact line.

    python3 scripts/board_scan.py --out /tmp/hunt [--only owner/repo]
"""
import argparse, gzip, io, json, os, re, sys, tarfile, urllib.request, concurrent.futures, posixpath

MAX_FILE = 400_000
SKIP_DIR = re.compile(r"(^|/)(node_modules|vendor|vendors|third[_-]?party|3rdparty|dist|build|out|target|bower_components|_site|\.git|site-packages|extern|external|deps|generated|__snapshots__|fixtures|testdata|test[_-]?data|versioned_docs|i18n|locale|locales|translations|l10n|po|legacy|archive|archived|deprecated|examples?/data|\.yarn|wwwroot/lib|static/lib|assets/vendor|assets/lib|public/vendor|public/lib|coverage|htmlcov|\.next|venv|\.venv)(/|$)", re.I)
SKIP_FILE = re.compile(r"(\.min\.(js|css)$|\.bundle\.js$|\.lock$|-lock\.(json|yaml)$|\.map$|\.snap$|\.svg$|(^|/)changelog|(^|/)changes\.|(^|/)history\.|(^|/)news(\.|$)|(^|/)release[-_]?notes|(^|/)authors|(^|/)licen[sc]e|(^|/)copying|(^|/)notice)", re.I)
TEXT_EXT = {".html", ".htm", ".jsx", ".tsx", ".js", ".ts", ".vue", ".svelte", ".astro", ".md", ".mdx", ".rst", ".njk", ".hbs", ".ejs", ".erb", ".liquid", ".pug", ".php",
            ".py", ".yml", ".yaml", ".toml", ".css", ".scss", ".txt", ".json", ".go", ".rb", ".java", ".kt", ".rs", ".c", ".cc", ".cpp", ".h", ".hpp", ".dart", ".swift"}
MARKUP = {".html", ".htm", ".jsx", ".tsx", ".vue", ".svelte", ".astro", ".njk", ".hbs", ".ejs", ".erb", ".liquid", ".php"}
PROSE = {".md", ".mdx", ".rst"}
CODE = {".py", ".js", ".ts", ".jsx", ".tsx", ".go", ".rb", ".java", ".kt", ".rs", ".c", ".cc", ".cpp", ".h", ".hpp", ".dart", ".swift", ".vue", ".svelte"}

# Misspellings that are never a correct English word, an identifier or a
# British/American variant. Kept short on purpose: precision over volume.
TYPOS = {
    "recieve": "receive", "recieved": "received", "recieves": "receives", "occured": "occurred", "occurence": "occurrence", "occurences": "occurrences",
    "seperate": "separate", "seperated": "separated", "seperately": "separately", "seperator": "separator", "definately": "definitely", "accomodate": "accommodate",
    "dependancy": "dependency", "dependancies": "dependencies", "enviroment": "environment", "enviroments": "environments", "succesful": "successful",
    "succesfully": "successfully", "sucessful": "successful", "sucessfully": "successfully", "neccessary": "necessary", "neccesary": "necessary", "existance": "existence",
    "refered": "referred", "paramter": "parameter", "paramters": "parameters", "funtion": "function", "funtions": "functions", "lenght": "length",
    "retreive": "retrieve", "retreived": "retrieved", "begining": "beginning", "calender": "calendar", "commited": "committed", "comitted": "committed",
    "compatability": "compatibility", "concensus": "consensus", "consistant": "consistent", "convinient": "convenient", "embarass": "embarrass", "explicitely": "explicitly",
    "immediatly": "immediately", "independant": "independent", "interupt": "interrupt", "maintainance": "maintenance", "noticable": "noticeable", "ocurred": "occurred",
    "persistant": "persistent", "prefered": "preferred", "priviledge": "privilege", "priviledges": "privileges", "publically": "publicly", "reccomend": "recommend",
    "recomend": "recommend", "refering": "referring", "responsability": "responsibility", "succesive": "successive", "supress": "suppress", "threshhold": "threshold",
    "tommorow": "tomorrow", "transfered": "transferred", "truely": "truly", "untill": "until", "usefull": "useful", "wich": "which", "writting": "writing",
    "acheive": "achieve", "acheived": "achieved", "adress": "address", "agressive": "aggressive", "apparant": "apparent", "arguement": "argument", "arguements": "arguments",
    "avaliable": "available", "availible": "available", "beleive": "believe", "completly": "completely", "configuraton": "configuration", "containes": "contains",
    "curently": "currently", "defualt": "default", "depreciated": "deprecated", "desciption": "description", "diffrent": "different", "documention": "documentation",
    "excecute": "execute", "exisiting": "existing", "foward": "forward", "garantee": "guarantee", "gaurantee": "guarantee", "happend": "happened", "implemention": "implementation",
    "infomation": "information", "informations": "information", "initalize": "initialize", "instalation": "installation", "intial": "initial", "libary": "library",
    "mesage": "message", "neccessarily": "necessarily", "overriden": "overridden", "pacakge": "package", "peformance": "performance", "posible": "possible",
    "probaly": "probably", "proccess": "process", "propery": "property", "recomended": "recommended", "relevent": "relevant", "reponse": "response", "requried": "required",
    "resouce": "resource", "resouces": "resources", "sepcific": "specific", "similiar": "similar", "simliar": "similar", "specfic": "specific", "specifiy": "specify",
    "strucutre": "structure", "sucess": "success", "suport": "support", "suported": "supported", "synchronisation ": "synchronisation", "teh": "the", "thier": "their",
    "unneccessary": "unnecessary", "unecessary": "unnecessary", "upto": "up to", "useage": "usage", "varient": "variant", "verison": "version", "visable": "visible",
    "wether": "whether", "whith": "with", "writen": "written", "alot": "a lot", "accross": "across", "addtional": "additional", "allready": "already", "alway": "always",
}
TYPOS = {k.strip(): v for k, v in TYPOS.items() if k.strip() not in ("depreciated", "informations", "upto", "alway", "adress", "supress", "propery")}
TYPO_RE = re.compile(r"(?<![\w/.\-_@#:=`])(" + "|".join(sorted(TYPOS, key=len, reverse=True)) + r")(?![\w/\-_@`(=])", re.I)

TWITTER_ICON = re.compile(r"(fa-twitter\b|fa-square-twitter|FaTwitter\b|FaTwitterSquare|\bbi-twitter\b(?!-x)|mdi-twitter|\bTwitterIcon\b|icon-twitter\b|logo-twitter|ri-twitter-(fill|line)|\bSiTwitter\b|AiOutlineTwitter|AiFillTwitter|BsTwitter\b(?!X)|simple-icons:twitter\b|mdi:twitter|ion-social-twitter|twitter-bird|twitter[-_]?(icon|logo)\.(png|svg|webp|jpg))")
COPYRIGHT = re.compile(r"(©|&copy;|\bcopyright\b)[^\n]{0,40}?\b(20(?:0\d|1\d|2[0-4]))\b(?!\s*(?:-|–|—|&ndash;|&mdash;|to)\s*(?:20\d\d|present|now|\{|<))", re.I)
COPYRIGHT_FILES = re.compile(r"(footer|layout|base\.|default\.|_config\.ya?ml$|docusaurus\.config|mkdocs\.ya?ml$|conf\.py$|(hugo|config)\.(toml|ya?ml)$|index\.html?$|theme\.config|site\.(json|ya?ml)$)", re.I)
IMG_TAG = re.compile(r"<img\b[^>]*?>", re.S)
HTML_TAG = re.compile(r"<html\b[^>]*>", re.I)
ACTIONS_OLD = re.compile(r"uses:\s*(actions/(?:upload-artifact|download-artifact)@v[123]\b|actions/checkout@v[12]\b|actions/setup-(?:node|python|java|go)@v[12]\b|actions/cache@v[12]\b)")
PY_DEPRECATED = [
    (re.compile(r"^\s*(?:from\s+distutils[.\s]|import\s+distutils\b)"), "distutils", "`distutils` was removed in Python 3.12", "medium",
     "Replace it with the `setuptools`, `shutil`, `sysconfig` or `packaging` equivalent (PEP 632 has the mapping), and confirm the module still imports on Python 3.12+."),
    (re.compile(r"\.assert(?:Equals|NotEquals|AlmostEquals|RegexpMatches|ItemsEqual|Raises Regexp|_)\("), "unittest-aliases", "deprecated `unittest` aliases (`assertEquals`, `assertRegexpMatches`, ...) were removed in Python 3.12", "easy",
     "Rename to `assertEqual` / `assertNotEqual` / `assertAlmostEqual` / `assertRegex` / `assertCountEqual` and run the test file."),
    (re.compile(r"\bdatetime\.utcnow\(\)|\bdatetime\.utcfromtimestamp\("), "utcnow", "`datetime.utcnow()` / `utcfromtimestamp()` are deprecated since Python 3.12", "easy",
     "Use `datetime.now(datetime.timezone.utc)` / `datetime.fromtimestamp(ts, datetime.timezone.utc)`. Check each call site: the new value is timezone-aware, so comparisons with naive datetimes need the same change."),
    (re.compile(r"^\s*import\s+imp\s*$|^\s*from\s+imp\s+import\b"), "imp", "the `imp` module was removed in Python 3.12", "medium",
     "Port to `importlib` (`importlib.util.spec_from_file_location`, `importlib.reload`, ...)."),
    (re.compile(r"\b(?:log|logger|logging|LOG|_log|_logger|LOGGER)\.warn\("), "logger-warn", "`Logger.warn()` is a deprecated alias of `warning()` (removed in Python 3.13)", "easy",
     "Rename the calls to `.warning(`."),
    (re.compile(r"\byaml\.load\((?!.*Loader)(?!.*safe)[^\n]*\)\s*$"), "yaml-load", "`yaml.load()` is called without a `Loader`, which PyYAML 6 rejects and which is unsafe on untrusted input", "medium",
     "Use `yaml.safe_load(...)` unless the file really needs custom tags; add a small test that loads a sample."),
]
JS_DEPRECATED = [
    (re.compile(r"^\s*(?:async\s+)?(componentWillMount|componentWillReceiveProps|componentWillUpdate)\s*\("), "react-legacy-lifecycle", "legacy React lifecycle methods (`componentWillMount`, `componentWillReceiveProps`, `componentWillUpdate`) that React warns about and that break under strict/concurrent rendering", "medium",
     "Move the logic to `componentDidMount` / `componentDidUpdate` / `getDerivedStateFromProps` (or convert the component to hooks) and check the component still behaves the same."),
]
TODO_RE = re.compile(r"(?:#|//|/\*|\*|--|<!--)\s*(TODO|FIXME|XXX|HACK)(?:\([\w .@-]{1,30}\))?[:\s]\s*([A-Za-z].{24,220})")
TRAVIS = re.compile(r"https?://(?:api\.)?travis-ci\.org/[^\s)\"'>\]]+")
MD_LINK = re.compile(r"(?<!\!)\[([^\]\n]{1,120})\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
URL_RE = re.compile(r"https?://[^\s<>\"'`)\]}|\\^]+")
DOCKER_MAINT = re.compile(r"^\s*MAINTAINER\s+\S", re.M)
TW_CLASS = re.compile(r"class(?:Name)?\s*=\s*(?:\"([^\"]{8,400})\"|'([^']{8,400})'|\{`([^`]{8,400})`\})")
TW_LIGHT_BG = re.compile(r"(?<![:\w-])bg-(?:white|gray-50|gray-100|slate-50|slate-100|neutral-50|zinc-50)\b")
TW_LIGHT_TEXT = re.compile(r"(?<![:\w-])text-(?:black|gray-900|gray-800|slate-900|slate-800|neutral-900|zinc-900)\b")
VENDORED = re.compile(r"(^|/)(lib|libs|Lib|themes?|_sass|sass|media|public|static|assets|contrib|plugins|ext|submodules?|backup|old|[\w.-]*-old|bundled|thirdparty|packages/[^/]+/vendor)(/)")
OLD_PROSE = re.compile(r"(^|/)(_posts|_blog|blogs?|posts|news|stable|releases?|minutes|meetings?|gsoc[\w-]*|archives?|archived-[\w-]*|nostarch|proposals?|_gsocproposals)(/)|(^|/)(19|20)\d\d([/_-]|$)", re.I)
GENERATED_HTML = re.compile(r"<meta\s+name=[\"']generator|pkgdown|doxygen|coqdoc|javadoc|sphinx|docutils|jekyll-|hugo 0\.", re.I)
ROOT_TEMPLATE = re.compile(r"(^|/)(index|default|base|layout|main|404|_document|app)\.(html?|njk|hbs|ejs|erb|liquid|php)$", re.I)
NOT_A_PAGE = re.compile(r"mail|newsletter|test|example|sample|demo|harness|fixture|template[s]?/email|snippet|storybook|coverage|report|gen-?docs?|generated|apidocs?|javadoc|benchmark", re.I)
DUP_WORD = re.compile(r"(?<![\w'-])(the|an|to|of|in|is|and|for|with|on|be|are|was|from|this|can|will)\s+\1(?![\w'-])")
LOREM = re.compile(r"lorem ipsum dolor sit amet", re.I)
MD_IMG_NOALT = re.compile(r"!\[\s*\]\((?!\s*\))[^)\n]+\)")
MUTABLE_DEFAULT = re.compile(r"^\s*(?:async\s+)?def\s+\w+\s*\([^)]*?\b\w+\s*(?::\s*[\w\[\], .|]+)?=\s*(\[\]|\{\}|set\(\)|dict\(\)|list\(\))\s*[,)]")
GO_IOUTIL = re.compile(r"^\s*(?:import\s+)?(?:\w+\s+)?\"io/ioutil\"")
NEW_BUFFER = re.compile(r"\bnew Buffer\(")
COMPOSE_VERSION = re.compile(r"^version:\s*['\"]?[23]", re.M)
OLD_NODE = re.compile(r"^\s*node-version:\s*['\"]?(10|12|14|16)(\.x|\.\d+)*['\"]?\s*$")
OLD_PY = re.compile(r"python-version:.*?['\"\[ ,](2\.7|3\.5|3\.6|3\.7)['\"\], ]")
PY_DEF = re.compile(r"^(def|class)\s+([A-Za-z]\w*)\s*[(:]", re.M)
JS_EXPORT = re.compile(r"^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|class)\s+([A-Za-z_$][\w$]*)", re.M)


def ext(path):
    return os.path.splitext(path)[1].lower()


def line_of(text, pos):
    return text.count("\n", 0, pos) + 1


def line_text(text, lineno):
    lines = text.split("\n")
    return lines[lineno - 1].strip()[:240] if 0 < lineno <= len(lines) else ""


def is_test_path(p):
    return bool(re.search(r"(^|/)(tests?|__tests__|spec|specs|testing|e2e|cypress|playwright)(/|$)|(^|/)test_[^/]+\.py$|_test\.(py|go|dart)$|\.(test|spec)\.[jt]sx?$|(^|/)conftest\.py$", p, re.I))


def scan(repo, files):
    """files: {path: text}. Returns a list of raw findings."""
    out = []
    paths = set(files)
    all_paths = repo["_all_paths"]
    dirs = set()
    for p in all_paths:
        d = posixpath.dirname(p)
        while d:
            dirs.add(d); d = posixpath.dirname(d)

    def add(kind, title, difficulty, labels, why, fix, ev, **extra):
        out.append({"kind": kind, "title": title, "difficulty": difficulty, "labels": labels, "why": why, "fix": fix, "evidence": ev[:8], "count": len(ev), **extra})

    tw_dark_uses = sum(t.count("dark:") for p, t in files.items() if ext(p) in MARKUP)
    viewport_ev, lorem_ev, mdimg_by_file, mutable_ev, ioutil_ev, newbuf_ev, compose_ev, node_ev, pyver_ev, maint_ev = [], [], {}, [], [], [], [], [], [], []
    twitter_ev, alt_by_file, lang_ev, copy_ev, actions_ev, travis_ev, typos_by_file, todo_ev, dark_by_file = [], {}, [], [], [], [], {}, [], {}
    py_dep = {k[1]: [] for k in PY_DEPRECATED}
    js_dep = {k[1]: [] for k in JS_DEPRECATED}
    links = []
    test_blob = []
    for p, t in files.items():
        if is_test_path(p) and ext(p) in CODE:
            test_blob.append(p + "\n" + t)
    test_text = "\n".join(test_blob)
    n_tests = len(test_blob)

    for p, t in files.items():
        e = ext(p)
        base = posixpath.basename(p).lower()
        testish = is_test_path(p)
        if e in MARKUP | {".js", ".ts", ".md", ".mdx", ".yml", ".yaml", ".toml", ".json", ".pug"} and not testish:
            for m in TWITTER_ICON.finditer(t):
                ln = line_of(t, m.start())
                lt = line_text(t, ln)
                if lt.startswith(("//", "<!--", "#", "*", "/*", "{/*")) or NOT_A_PAGE.search(p) or re.search(r"fontawesome|font-awesome|icons?\.(html|json|ya?ml|js|ts)$|demo|backup|cheatsheet", p, re.I) or len(TWITTER_ICON.findall(t)) > 6:
                    continue
                twitter_ev.append({"path": p, "line": ln, "text": lt})
                break
        if e in MARKUP and not testish:
            if e in (".html", ".htm", ".astro", ".njk", ".hbs", ".ejs", ".erb", ".liquid", ".php", ".tsx", ".jsx"):
                m = HTML_TAG.search(t)
                if m and "lang" not in m.group(0).lower() and "{" not in m.group(0) and "<%" not in m.group(0) and "<head" in t.lower() and e in (".html", ".htm") and ROOT_TEMPLATE.search(p) and not NOT_A_PAGE.search(p) and not GENERATED_HTML.search(t[:6000]) and "xmlns" not in m.group(0) and not VENDORED.search(p.replace("public/index.html", "x")) and len(lang_ev) < 4:
                    ln = line_of(t, m.start())
                    lang_ev.append({"path": p, "line": ln, "text": line_text(t, ln)})
                if m and e in (".html", ".htm") and ROOT_TEMPLATE.search(p) and not NOT_A_PAGE.search(p) and not GENERATED_HTML.search(t[:6000]) and "</head>" in t.lower() and "<title" in t.lower() and "viewport" not in t.lower() and "flutter" not in t.lower() and not re.search(r"\{%\s*include|<%[-=]?\s*(include|render|yield)|\{\{\s*(>|partial|template|block)|<!--#include", t[: t.lower().find("</head>")]) and not VENDORED.search(p.replace("public/index.html", "x")) and len(viewport_ev) < 3:
                    hl = line_of(t, t.lower().find("<head"))
                    viewport_ev.append({"path": p, "line": hl, "text": line_text(t, hl)})
            for m in IMG_TAG.finditer(t):
                tag = m.group(0)
                if re.search(r"\balt\b", tag) or "{..." in tag or "v-bind=" in tag or "aria-hidden" in tag or 'role="presentation"' in tag or "<%" in tag or "{{" in tag and "alt" in tag or "#if" in tag:
                    continue
                if re.search(r"(width|height)=[\"']?1[\"'\s>]", tag) or re.search(r"['\"]\s*\+|\+\s*['\"]|\$\{|<\?|src=[\"']data:", tag) or OLD_PROSE.search(p):  # tracking pixel, or built by string concatenation
                    continue
                if (e in (".html", ".htm") and GENERATED_HTML.search(t[:6000])) or VENDORED.search(p.replace("public/", "x/")) or NOT_A_PAGE.search(p):
                    continue
                ln = line_of(t, m.start())
                alt_by_file.setdefault(p, []).append({"path": p, "line": ln, "text": re.sub(r"\s+", " ", tag)[:240]})
            if tw_dark_uses >= 15 and e in (".jsx", ".tsx", ".vue", ".svelte", ".astro", ".html"):
                for m in TW_CLASS.finditer(t):
                    cls = m.group(1) or m.group(2) or m.group(3)
                    if "dark:" in cls or "${" in cls:
                        continue
                    if TW_LIGHT_BG.search(cls) and (TW_LIGHT_TEXT.search(cls) or re.search(r"(?<![:\w-])border-(gray|slate|neutral|zinc)-[123]00\b", cls)):
                        ln = line_of(t, m.start())
                        dark_by_file.setdefault(p, []).append({"path": p, "line": ln, "text": line_text(t, ln)})
        if (COPYRIGHT_FILES.search(p) and e in MARKUP | {".yml", ".yaml", ".toml", ".py", ".js", ".ts", ".json", ".md"}) and not testish and len(copy_ev) < 3:
            for i, line in enumerate(t.split("\n"), 1):
                if len(line) > 400 or re.search(r"licen[sc]e|spdx|all rights reserved\.\s*$|@copyright|\* copyright|^\s*(#|//|/\*|\*|<!--)", line, re.I) and not re.search(r"<footer|</p>|</span>|</div>", line):
                    continue
                m = COPYRIGHT.search(line)
                if m and i <= 15 and not base.endswith((".py", ".yml", ".yaml", ".toml")) and not re.search(r"<\w+", line):
                    continue
                if m and not re.search(r"20(2[5-9]|[3-9]\d)", line) and "%" not in line and "year" not in line.lower() and "date" not in line.lower() and "{{" not in line and "${" not in line:
                    copy_ev.append({"path": p, "line": i, "text": line.strip()[:240], "year": m.group(2)})
                    break
        if p.startswith(".github/workflows/") and e in (".yml", ".yaml"):
            for i, line in enumerate(t.split("\n"), 1):
                m = ACTIONS_OLD.search(line)
                if m and not line.lstrip().startswith("#"):
                    actions_ev.append({"path": p, "line": i, "text": line.strip()[:200], "action": m.group(1)})
                m = OLD_NODE.search(line)
                if m:
                    node_ev.append({"path": p, "line": i, "text": line.strip()[:200], "v": m.group(1)})
                m = OLD_PY.search(line)
                if m and not line.lstrip().startswith("#"):
                    pyver_ev.append({"path": p, "line": i, "text": line.strip()[:200], "v": m.group(1)})
        if re.match(r"(docker-)?compose[\w.-]*\.ya?ml$", base) and not testish:
            m = COMPOSE_VERSION.search(t)
            if m:
                ln = line_of(t, m.start())
                compose_ev.append({"path": p, "line": ln, "text": line_text(t, ln)})
        if e in PROSE and not testish and not VENDORED.search(p):
            if repo["kind"] == "site" and not OLD_PROSE.search(p):
                m = LOREM.search(t)
                if m and "template" not in p.lower() and "example" not in p.lower():
                    ln = line_of(t, m.start()); lorem_ev.append({"path": p, "line": ln, "text": line_text(t, ln)})
            for m in (TRAVIS.finditer(t) if "/" not in p and base.startswith("readme") else []):
                ln = line_of(t, m.start())
                travis_ev.append({"path": p, "line": ln, "text": line_text(t, ln)})
                break
            in_code = False
            for i, line in enumerate(t.split("\n"), 1):
                if line.lstrip().startswith(("```", "~~~")):
                    in_code = not in_code; continue
                if in_code or len(line) > 600 or line.startswith("    "):
                    continue
                if OLD_PROSE.search(p):
                    break
                plain = re.sub(r"`[^`]*`|https?://\S+|\]\([^)]*\)|<[^>]+>|\*\*|__", " § ", line)
                if not line.lstrip().startswith(("|", ">", "#!", "$")):
                    for m in DUP_WORD.finditer(plain):
                        typos_by_file.setdefault(p, []).append({"path": p, "line": i, "text": line.strip()[:240], "word": m.group(0), "fix": m.group(1)})
                    for m in (MD_IMG_NOALT.finditer(line) if not re.search(r"badge|shields\.io|travis|/workflows/|codecov|coveralls", line, re.I) else []):
                        mdimg_by_file.setdefault(p, []).append({"path": p, "line": i, "text": line.strip()[:240]})
                for m in TYPO_RE.finditer(plain):
                    w = m.group(1)
                    if w.isupper() or (w[0].isupper() and not plain.lstrip().startswith(w) and not re.search(r"[.!?:]\s+" + re.escape(w), plain)):
                        continue  # likely a name
                    typos_by_file.setdefault(p, []).append({"path": p, "line": i, "text": line.strip()[:240], "word": w.lower(), "fix": TYPOS[w.lower()]})
            # links: only where GitHub renders the file itself (README, CONTRIBUTING, docs of a code repo)
            if base.startswith(("readme", "contributing", "install", "getting")) or (repo["kind"] == "code" and (p.startswith("docs/") or p.startswith("doc/")) and e == ".md"):
                in_code = False
                for i, line in enumerate(t.split("\n"), 1):
                    if line.lstrip().startswith(("```", "~~~")):
                        in_code = not in_code; continue
                    if in_code:
                        continue
                    for m in MD_LINK.finditer(line):
                        target = m.group(2).strip("<>")
                        if target.startswith(("http://", "https://")):
                            links.append({"path": p, "line": i, "text": line.strip()[:240], "url": target.rstrip(".,;")})
                        elif e in (".md",) and not target.startswith(("#", "mailto:", "tel:", "/", "{", "$", "data:", "javascript:", "ftp:", "irc:", "<")) and ":" not in target.split("/")[0] and (base.startswith(("readme", "contributing")) and "/" not in p or repo["kind"] == "code"):
                            rel = target.split("#")[0].split("?")[0]
                            if not rel or "{" in rel or "%" in rel or "*" in rel or OLD_PROSE.search(p):
                                continue
                            if not re.search(r"\.(md|rst|txt|png|jpe?g|gif|svg|pdf|py|js|ts|json|ya?ml|toml|sh|ipynb|html)$|/$", rel, re.I):
                                continue  # Sphinx/MyST targets and site routes are not files
                            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(p), rel))
                            if resolved.startswith(".."):
                                continue
                            cands = {resolved, resolved.rstrip("/"), resolved + ".md", resolved + ".html", resolved + "/README.md", resolved + "/index.md"}
                            if not (cands & all_paths) and resolved.rstrip("/") not in dirs and not repo["_truncated"] and not repo["_has_submodules"]:
                                # html → md built docs are routes, not files
                                if resolved.endswith(".html") and (resolved[:-5] + ".md" in all_paths or resolved[:-5] + ".rst" in all_paths):
                                    continue
                                out.append({"kind": "broken-relative-link", "title": f"Broken link in {p}: `{target}` does not exist in the repository", "difficulty": "easy", "labels": ["docs"],
                                            "why": f"`{p}` links to `{target}`, which resolves to `{resolved}`. No such file or directory exists at this commit, so the link 404s on GitHub.",
                                            "fix": "Find where the target moved (check `git log --diff-filter=R --follow` or search the repo for the old file name) and point the link at it; if the page was deleted, remove the link or replace it with the current equivalent.",
                                            "evidence": [{"path": p, "line": i, "text": line.strip()[:240]}], "count": 1})
            elif base.startswith("readme") is False and e == ".md" and repo["kind"] == "site":
                pass
        if e == ".py" and not VENDORED.search(p):
            for i, line in enumerate(t.split("\n"), 1):
                if line.lstrip().startswith("#"):
                    continue
                if re.search(r"(^|/)(migrations|syntaxes?|assets|files)/|(^|/)conf\.py$|patch-", p):
                    break
                if not testish and MUTABLE_DEFAULT.search(line):
                    mutable_ev.append({"path": p, "line": i, "text": line.strip()[:200]})
                for rx, key, _, _, _ in PY_DEPRECATED:
                    if key == "unittest-aliases" and not testish:
                        continue
                    if rx.search(line):
                        py_dep[key].append({"path": p, "line": i, "text": line.strip()[:200]})
        if e == ".go" and not testish and not VENDORED.search(p):
            for i, line in enumerate(t.split("\n"), 1):
                if GO_IOUTIL.search(line):
                    ioutil_ev.append({"path": p, "line": i, "text": line.strip()[:200]}); break
        if e in (".js", ".jsx", ".ts", ".tsx") and not testish and not VENDORED.search(p):
            for i, line in enumerate(t.split("\n"), 1):
                if False:
                    newbuf_ev.append({"path": p, "line": i, "text": line.strip()[:200]})
                for rx, key, _, _, _ in JS_DEPRECATED:
                    if rx.search(line):
                        js_dep[key].append({"path": p, "line": i, "text": line.strip()[:200]})
        if e in CODE and not testish and not VENDORED.search(p):
            for i, line in enumerate(t.split("\n"), 1):
                if len(line) > 300:
                    continue
                m = TODO_RE.search(line)
                if m and len(m.group(2).split()) >= 6 and not re.search(r"https?://|#\d+|\bissue\b|\bticket\b|upstream|\bJIRA\b|[A-Z]{2,}-\d+", m.group(2)):
                    todo_ev.append({"path": p, "line": i, "text": line.strip()[:260], "tag": m.group(1).upper(), "note": m.group(2).strip().rstrip("*/ ->")})
        if base == "dockerfile" or base.startswith("dockerfile."):
            for i, line in enumerate(t.split("\n"), 1):
                if re.match(r"\s*MAINTAINER\s+\S", line):
                    maint_ev.append({"path": p, "line": i, "text": line.strip()[:200]}); break

    if maint_ev:
        add("dockerfile-maintainer", (f"`{maint_ev[0]['path']}` uses" if len(maint_ev) == 1 else f"{len(maint_ev)} Dockerfiles use") + " the deprecated `MAINTAINER` instruction", "easy", ["chore"],
            "Docker deprecated `MAINTAINER` in favour of labels; current BuildKit prints a `MaintainerDeprecated` warning on every build.",
            "Replace it with `LABEL org.opencontainers.image.authors=\"...\"` (same value) in every listed Dockerfile and confirm `docker build` no longer warns.", maint_ev)
    if viewport_ev:
        add("viewport", f"`{viewport_ev[0]['path']}` has no viewport meta tag, so the page is not mobile-friendly", "easy", ["ui"],
            "Without `<meta name=\"viewport\">` phones render the page at desktop width and shrink it, so text is tiny and the layout cannot respond.",
            "Add `<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` inside `<head>`, then open the page at 375px wide (browser dev tools) and fix anything that overflows. Attach before/after phone-width screenshots.", viewport_ev)
    if lorem_ev:
        add("lorem", f"Placeholder \"Lorem ipsum\" text is still in `{lorem_ev[0]['path']}`", "easy", ["docs", "ui"],
            "The page ships filler text instead of real content.",
            "Check whether the page is published (find it on the live site). Replace the filler with real content written from the project's docs, or remove the unused section/page. Ask the maintainers what belongs there if it is not obvious.", lorem_ev)
    for p, ev in sorted(mdimg_by_file.items(), key=lambda kv: -len(kv[1]))[:1]:
        if len(ev) >= 2 and not OLD_PROSE.search(p):
            add("md-img-alt", f"Images in `{p}` have empty alt text ({len(ev)} images)", "easy", ["a11y", "docs"],
                "Markdown images written as `![](...)` render with no alternative text, so screen-reader users and anyone with images blocked get nothing.",
                "Open each image and write a short description of what it shows between the square brackets (`![Settings dialog with the Theme tab open](...)`). Describe the content, not the file name.", ev)
    if mutable_ev:
        nf = len({x["path"] for x in mutable_ev})
        add("py-mutable-default", f"Python: {len(mutable_ev)} function{'s' if len(mutable_ev) != 1 else ''} use a mutable default argument (`=[]` / `={{}}`)", "easy" if len(mutable_ev) <= 4 else "medium", ["code", "bug"],
            "A default such as `def f(x=[])` is created once and shared by every call, so a function that appends to or mutates it leaks state between calls. It is one of the most common latent Python bugs.",
            "For each function, read the body: if the argument is mutated or returned, switch to `x=None` and create the list/dict inside (`if x is None: x = []`), and add a test that calls the function twice. If it is only read, the same change is still the safe idiom. Keep the public signature compatible.", mutable_ev)
    if ioutil_ev:
        add("go-ioutil", f"Go: {len(ioutil_ev)} file{'s' if len(ioutil_ev) != 1 else ''} still import the deprecated `io/ioutil` package", "easy" if len(ioutil_ev) <= 6 else "medium", ["code"],
            "`io/ioutil` has been deprecated since Go 1.16; linters (staticcheck SA1019) flag every use.",
            "Replace `ioutil.ReadFile/WriteFile/ReadDir/TempDir/TempFile` with the `os` equivalents and `ioutil.ReadAll/Discard/NopCloser` with `io`. Note `os.ReadDir` returns `[]os.DirEntry`, not `[]os.FileInfo`, so adapt callers. Run `go build ./... && go test ./...`.", ioutil_ev)
    if newbuf_ev:
        add("js-new-buffer", f"Node: `new Buffer()` is used in {len(newbuf_ev)} place{'s' if len(newbuf_ev) != 1 else ''} (deprecated and unsafe)", "easy" if len(newbuf_ev) <= 5 else "medium", ["code", "bug"],
            "The `Buffer` constructor is deprecated (DEP0005) because `new Buffer(number)` returns uninitialised memory; Node prints a deprecation warning at run time.",
            "Use `Buffer.from(value, encoding)` for strings/arrays and `Buffer.alloc(size)` for sizes. Check the argument type at each call site before choosing.", newbuf_ev)
    if compose_ev:
        add("compose-version", "Compose files still declare the obsolete top-level `version:` key", "easy", ["chore"],
            "Docker Compose v2 ignores `version:` and prints \"the attribute `version` is obsolete\" on every command.",
            "Remove the `version:` line from each listed file and run `docker compose config` to confirm the file still validates without warnings.", compose_ev)
    if node_ev:
        vs = sorted({x["v"] for x in node_ev}, key=int)
        add("ci-old-node", f"CI runs on end-of-life Node.js {', '.join(vs)}", "medium", ["ci"],
            "These workflows pin a Node.js release that no longer gets security fixes; newer dependencies drop support for it, so installs start failing without any change in the repository.",
            "Check `engines` in package.json and what the project supports, move the workflow to the current LTS, run the build and tests, and fix what breaks. Mention in the PR which versions you tested.", node_ev)
    if pyver_ev:
        vs = sorted({x["v"] for x in pyver_ev})
        add("ci-old-python", f"CI matrix still lists end-of-life Python {', '.join(vs)}", "medium", ["ci"],
            "These Python versions are past end of life and are not available on current `ubuntu-latest` runners, so the matrix entry fails at setup or silently holds the code back from newer syntax.",
            "Look at `python_requires` / classifiers to see what the project claims to support. Propose dropping the dead versions and adding the current ones (3.12, 3.13) in the workflow and package metadata together, and get the test suite green.", pyver_ev)
    if twitter_ev:
        add("twitter-icon", "Social links still show the old Twitter bird icon instead of the X logo", "easy", ["ui"],
            "Twitter was renamed X in 2023 and the bird logo was retired. The site still renders the Twitter icon for its social link, which looks dated next to other up-to-date icons.",
            "Swap the icon for the X one from the same icon set (for example `fa-x-twitter` in Font Awesome 6.4.2+, `FaXTwitter` in react-icons, `bi-twitter-x` in Bootstrap Icons, `mdi-twitter` → a custom X SVG where the set has none), update the label/`aria-label`/title text from \"Twitter\" to \"X\" and, if the link points at twitter.com, point it at x.com. Check the icon set version in use actually ships the X glyph; if not, bump it or inline an SVG. Attach before/after screenshots in light and dark themes.",
            twitter_ev)
    for p, ev in sorted(alt_by_file.items(), key=lambda kv: -len(kv[1]))[:3]:
        add("img-alt", f"Images in `{p}` have no `alt` text ({len(ev)} {'image' if len(ev) == 1 else 'images'})", "easy", ["a11y", "ui"],
            "`<img>` elements without an `alt` attribute are announced by screen readers as the file name or skipped unpredictably, and fail WCAG 1.1.1.",
            "Give each image a short description of what it shows; for purely decorative images use an empty `alt=\"\"`. Do not repeat adjacent caption text.",
            ev)
    if lang_ev:
        add("html-lang", f"`{lang_ev[0]['path']}` has no `lang` attribute on `<html>`", "easy", ["a11y"],
            "Without `<html lang=\"...\">` screen readers guess the pronunciation language and browsers cannot offer correct translation or hyphenation (WCAG 3.1.1).",
            "Add `lang=\"en\"` (or the page's real language) to the `<html>` tag in each listed file/template.",
            lang_ev)
    if copy_ev:
        y = copy_ev[0]["year"]
        add("stale-copyright", ("Docs" if copy_ev[0]["path"].endswith("conf.py") else "Footer") + f" copyright year is stuck at {y}", "easy", ["ui"],
            f"The site footer/config hard-codes the year {y}, so the page looks unmaintained.",
            "Render the year at build or run time (for example `new Date().getFullYear()`, `{{ now.Year }}` in Hugo, `{{ 'now' | date: '%Y' }}` in Jekyll, `datetime.date.today().year` in Sphinx `conf.py`) instead of bumping the number by hand. If the project prefers a start year, use a range such as `2015–<current>`.",
            copy_ev)
    if actions_ev:
        actions_ev.sort(key=lambda x: "artifact@" not in x["action"])
        broken = [x for x in actions_ev if "artifact@" in x["action"]]
        names = sorted({x["action"] for x in actions_ev})
        add("actions-outdated", ("CI uses `actions/upload-artifact`/`download-artifact` v3 or older, which GitHub has shut off" if broken else "GitHub Actions workflows pin retired major versions (" + ", ".join(names[:3]) + ")"),
            "easy", ["ci"],
            ("GitHub disabled v1–v3 of the artifact actions (v3 stopped working on 2025-01-30), so any job reaching these steps fails. " if broken else "") + "The pinned versions run on Node 12/16 runtimes that GitHub Actions has removed; runs log deprecation errors and can stop working without notice. Found: " + ", ".join(f"`{n}`" for n in names) + ".",
            "Bump each action to its current major (`checkout@v4`, `setup-node@v4`, `setup-python@v5`, `cache@v4`, `upload-artifact@v4`, `download-artifact@v4`). For the artifact actions read the v4 migration notes: artifact names must be unique per job and `download-artifact` merges differently. Open the PR and confirm the workflows go green.",
            actions_ev)
    if travis_ev:
        add("travis-badge", "README still shows a travis-ci.org badge/link (the service was shut down in 2021)", "easy", ["docs"],
            "travis-ci.org stopped building in June 2021; the badge is a dead image or reports a years-old state.",
            "Replace the badge with the one for the CI the project uses now (look in `.github/workflows/`), or remove it if there is none.",
            travis_ev)
    for p, ev in sorted(typos_by_file.items(), key=lambda kv: -len({x['word'] for x in kv[1]}))[:2]:
        fixes = {x["word"]: x["fix"] for x in ev}
        words = sorted(fixes)
        if is_generated_doc(p):
            continue
        add("typos", f"Spelling mistakes in `{p}` (" + ", ".join(f"{w} → {fixes[w]}" for w in words[:4]) + (", ..." if len(words) > 4 else "") + ")", "easy", ["docs"],
            "The document contains misspelled words that make it look unreviewed and hurt search.",
            "Fix the listed words, then read the whole file once and fix anything else you spot in the same PR (maintainers prefer one thorough pass over many one-word PRs). Do not touch code identifiers, quoted output or other languages.",
            ev)
    for rx, key, why, diff, fix in PY_DEPRECATED:
        ev = py_dep[key]
        if ev:
            nfiles = len({x["path"] for x in ev})
            add("py-" + key, f"Python: {why.split(' (')[0]} — {len(ev)} use{'s' if len(ev) != 1 else ''} in {nfiles} file{'s' if nfiles != 1 else ''}", "medium" if (diff == "medium" or nfiles > 8) else "easy",
                ["code"] + (["tests"] if key == "unittest-aliases" else []), why[0].upper() + why[1:] + ". The code below still uses it.", fix, ev)
    for rx, key, why, diff, fix in JS_DEPRECATED:
        ev = js_dep[key]
        if ev:
            add("js-" + key, f"React: {len(ev)} component{'s' if len(ev) != 1 else ''} still use legacy lifecycle methods", "medium" if len(ev) < 6 else "hard", ["code", "ui"], "The code uses " + why + ".", fix, ev)
    # maintainer-written TODO/FIXME notes: at most three, FIXME/HACK first
    todo_ev.sort(key=lambda x: (x["tag"] == "TODO", -len(x["note"])))
    seen_files = set()
    for x in todo_ev:
        if x["path"] in seen_files or len(seen_files) >= 3:
            continue
        seen_files.add(x["path"])
        note = x["note"][:110].rstrip()
        add("todo", f"Resolve {x['tag']} in `{x['path']}`: \"{note}{'…' if len(x['note']) > 110 else ''}\"", "hard" if x["tag"] in ("FIXME", "HACK") else "medium", ["code"],
            "A maintainer left this note in the source describing work that is still not done.",
            "Read the surrounding function and the file's git history (`git log -L`) to understand why the note was left, confirm it is still valid on the default branch, then implement it with a test that fails before your change. If the note is obsolete, a PR that removes it with an explanation is also useful. Ask in the project's chat before starting if the scope is unclear.",
            [x])
    for p, ev in sorted(dark_by_file.items(), key=lambda kv: -len(kv[1]))[:2]:
        add("dark-mode", f"Dark theme: `{p}` hard-codes light colours with no `dark:` variant ({len(ev)} place{'s' if len(ev) != 1 else ''})", "easy" if len(ev) <= 3 else "medium", ["ui", "theme"],
            "The project styles dark mode with Tailwind `dark:` classes, but these elements set a light background and dark text without a dark counterpart, so they stay bright (or become unreadable) when the dark theme is on.",
            "Run the site, switch to the dark theme and open the page that renders this component to confirm what it looks like. Add `dark:` background/text/border classes that match neighbouring components (reuse the tokens the project already uses, do not invent new colours). Attach light and dark before/after screenshots.",
            ev)
    # untested modules, only in repositories that already have a test suite
    if n_tests >= 8:
        cands = []
        for p, t in files.items():
            e = ext(p)
            if is_test_path(p) or VENDORED.search(p) or "tutorial" in (repo["repo"] + p).lower() or e not in (".py", ".ts", ".js") or t.count("\n") < 25 or t.count("\n") > 260:
                continue
            stem = posixpath.basename(p).rsplit(".", 1)[0]
            if stem.startswith("_") or stem in ("index", "setup", "conf", "config", "settings", "main", "types", "constants", "manage", "wsgi", "asgi", "urls", "admin", "apps", "version", "cli", "app") or len(stem) < 5:
                continue
            if not re.search(r"(^|/)(utils?|helpers?|common|core)(/|$)|utils?\.|helpers?\.", p, re.I) or re.search(r"(^|/)(docs?|examples?|scripts?|migrations|benchmarks?|tools/ci|\.github|website|demo|samples?)(/|$)", p, re.I):
                continue
            if e == ".py":
                names = [m.group(2) for m in PY_DEF.finditer(t) if not m.group(2).startswith("_")]
            else:
                names = JS_EXPORT.findall(t)
            names = [n for n in names if len(n) > 3]
            if len(names) < 2 or len(names) > 12:
                continue
            if re.search(r"\b" + re.escape(stem) + r"\b", test_text) or any(re.search(r"\b" + re.escape(n) + r"\b", test_text) for n in names):
                continue
            cands.append((p, names, e))
        for p, names, e in sorted(cands, key=lambda c: -len(c[1]))[:2]:
            add("missing-tests", f"Add unit tests for `{p}` (" + ", ".join(f"`{n}`" for n in names[:4]) + (", ..." if len(names) > 4 else "") + ")", "medium", ["tests"],
                f"The repository has a test suite ({n_tests} test files), but nothing in it imports this module or mentions any of its public names ({', '.join(names[:8])}), so its behaviour is unprotected.",
                "Follow the layout and runner of the neighbouring tests. Cover the normal path of each function plus the edge cases its code branches on (empty input, bad types, boundary values). If writing the tests exposes a bug, report it in the PR rather than changing behaviour silently.",
                [{"path": p, "line": 1, "text": "public names: " + ", ".join(names[:10])}])
    return out, links


def is_generated_doc(p):
    return bool(re.search(r"(^|/)(api|reference|_build|autogen|generated)(/|$)", p, re.I))


CACHED_ONLY = False


def fetch(repo, out_dir):
    name = f"{repo['owner']}__{repo['repo']}.json"
    dest = os.path.join(out_dir, "findings", name)
    cache = os.path.join(out_dir, "cache", name + ".gz")
    if os.path.exists(cache):
        with gzip.open(cache, "rt") as fh:
            c = json.load(fh)
        return finish(repo, c["files"], set(c["all_paths"]), c["truncated"], c["submods"], dest, name)
    if CACHED_ONLY:
        return name, "skipped (not cached)"
    url = f"https://codeload.github.com/{repo['owner']}/{repo['repo']}/tar.gz/{repo['sha']}"
    files, all_paths, truncated, submods = {}, set(), False, False
    total = 0
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "board-scan"})
        with urllib.request.urlopen(req, timeout=120) as r:
            tf = tarfile.open(fileobj=r, mode="r|gz")
            for m in tf:
                p = m.name.split("/", 1)[1] if "/" in m.name else ""
                if not p:
                    continue
                if m.isdir():
                    continue
                all_paths.add(p)
                if p == ".gitmodules":
                    submods = True
                if not m.isfile() or m.size > MAX_FILE or m.size == 0:
                    continue
                e = ext(p)
                b = posixpath.basename(p).lower()
                if not (e in TEXT_EXT or b == "dockerfile" or b.startswith("dockerfile.")) or SKIP_DIR.search(p) or SKIP_FILE.search(p):
                    continue
                if e == ".json" and not COPYRIGHT_FILES.search(p):
                    continue
                if total > 60_000_000:
                    truncated = True
                    continue
                f = tf.extractfile(m)
                if f is None:
                    continue
                try:
                    text = f.read().decode("utf-8")
                except UnicodeDecodeError:
                    continue
                if "\x00" in text:
                    continue
                files[p] = text
                total += len(text)
    except Exception as ex:
        return name, f"ERR {type(ex).__name__}: {ex}"
    with gzip.open(cache + ".tmp", "wt") as fh:
        json.dump({"files": files, "all_paths": sorted(all_paths), "truncated": truncated, "submods": submods}, fh)
    os.replace(cache + ".tmp", cache)
    return finish(repo, files, all_paths, truncated, submods, dest, name)


def finish(repo, files, all_paths, truncated, submods, dest, name):
    repo = dict(repo, _all_paths=all_paths, _truncated=truncated, _has_submodules=submods)
    findings, links = scan(repo, files)
    meta = {k: v for k, v in repo.items() if not k.startswith("_")}
    json.dump({"repo": meta, "nfiles": len(files), "findings": findings, "links": links}, open(dest, "w"))
    return name, f"{len(files)} files, {len(findings)} findings, {len(links)} links"


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); ap.add_argument("--only"); ap.add_argument("--workers", type=int, default=8); ap.add_argument("--cached-only", action="store_true")
    a = ap.parse_args()
    global CACHED_ONLY
    CACHED_ONLY = a.cached_only
    repos = json.load(open(os.path.join(a.out, "repos.json")))
    if a.only:
        repos = [r for r in repos if f"{r['owner']}/{r['repo']}" == a.only]
    os.makedirs(os.path.join(a.out, "findings"), exist_ok=True); os.makedirs(os.path.join(a.out, "cache"), exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(a.workers) as ex:
        for i, (name, status) in enumerate(ex.map(lambda r: fetch(r, a.out), repos), 1):
            print(f"{i}/{len(repos)} {name}: {status}", flush=True)


if __name__ == "__main__":
    main()
