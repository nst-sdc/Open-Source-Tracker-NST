/**
 * lib/org-themes.ts
 *
 * "Find your theme": every organisation on the organisations page sorted into
 * themes by what you would build there (art, music, robots, languages, cloud …).
 * A theme matches an organisation by hand-picked GSoC slugs, by its official
 * GSoC category, by programme (CNCF is cloud), or by words in its name,
 * description, topics and technologies. One organisation can sit in several
 * themes; one that matches none goes under "Everything else".
 */
import type { GsocOrg, OrgCard, ProgramKey } from './org-explorer-types';

export type ThemeKey =
  | 'arts' | 'edit' | 'music' | 'games' | 'robot' | 'hardware' | 'learn' | 'lang' | 'cloud' | 'ai' | 'security'
  | 'science' | 'space' | 'health' | 'math' | 'data' | 'web' | 'os' | 'devtools' | 'maps' | 'social' | 'chain' | 'other';

export interface OrgTheme {
  key: ThemeKey;
  title: string;
  /** One line that sells the theme to a student. */
  hook: string;
  /** Gradient stops, and the ink used for text on light ground. */
  from: string;
  to: string;
  ink: string;
  /** GSoC dataset slugs that belong here whatever the rules say. */
  slugs?: string[];
  /** Official GSoC categories that put an organisation here. */
  categories?: string[];
  /** Programmes whose every organisation belongs here. */
  programs?: ProgramKey[];
  /** Whole words or phrases, matched in the name, description, topics and technologies. */
  words?: string[];
  /** Words matched in the organisation's name only ("Python Software Foundation", "The Rust Foundation"). */
  names?: string[];
}

export const ORG_THEMES: OrgTheme[] = [
  {
    key: 'arts', title: 'Arts & animation', hook: 'Paint, draw, model in 3D and animate. Build the tools artists use.',
    from: '#e11d48', to: '#f97316', ink: '#be123c',
    slugs: ['blender-foundation', 'synfig', 'gnu-image-manipulation-program', 'inkscape', 'graphite', 'kde-community', 'processing-foundation', 'society-for-arts-and-technology-sat', 'humanai', 'freecad', 'brl-cad', 'tiled'],
    words: ['animation', '2d/3d graphics', '3d graphics', 'computer graphics', '3d modeling', '3d modelling', 'game art', 'rendering', 'ray tracing', 'illustration', 'creative coding', 'digital arts', 'arts', 'drawing', 'painting', 'vector graphics', 'design tools', 'fonts', 'typography', 'photography', 'svg', 'opengl', 'vulkan', 'webgl', 'shader', 'shaders'],
  },
  {
    key: 'edit', title: 'Editing tools', hook: 'Photo, video, vector, document and code editors used every day.',
    from: '#2563eb', to: '#06b6d4', ink: '#1d4ed8',
    slugs: ['gnu-image-manipulation-program', 'inkscape', 'kde-community', 'blender-foundation', 'graphite', 'synfig', 'ffmpeg', 'videolan', 'ccextractor-development', 'tiled', 'neovim', 'libreoffice', 'moganlab', 'joplin', 'jabref-ev'],
    words: ['editor', 'text-editor', 'text editor', 'video editing', 'image editor', 'image editing', 'photo editing', 'office suite', 'word processor', 'note taking', 'note-taking', 'markdown', 'latex', 'typesetting', 'subtitles', 'ide'],
  },
  {
    key: 'music', title: 'Music & audio', hook: 'DJ apps, synths, sound engines and music discovery.',
    from: '#7c3aed', to: '#ec4899', ink: '#6d28d9',
    slugs: ['mixxx', 'grame', 'metabrainz-foundation-inc', 'sugar-labs', 'pharo-consortium', 'society-for-arts-and-technology-sat', 'ffmpeg', 'videolan'],
    words: ['music', 'audio', 'sound', 'midi', 'synthesizer', 'dsp', 'digital signal processing', 'speech', 'podcast', 'live music', 'dj', 'multimedia', 'codecs', 'streaming media'],
  },
  {
    key: 'games', title: 'Games', hook: 'Game engines, level editors and keeping classic games alive.',
    from: '#db2777', to: '#9333ea', ink: '#be185d',
    slugs: ['scummvm', 'tiled'],
    words: ['games', 'game', 'game engine', 'game engines', 'gaming', 'game development', 'emulator', 'emulation', 'chess'],
  },
  {
    key: 'robot', title: 'Robotics & drones', hook: 'Robots, drones, rovers and self-driving: code that moves things.',
    from: '#f59e0b', to: '#ef4444', ink: '#b45309',
    slugs: ['open-robotics', 'ardupilot', 'jderobot', 'dora-rs-tb', 'pal-robotics', 'librecube-initiative', 'mbdyn', 'robocomp', 'institute-for-artificial-intelligence', 'mobile-robot-programming-toolkit-mrpt'],
    words: ['robotics', 'robot', 'robots', 'ros', 'ros2', 'ros 2', 'drone', 'drones', 'uav', 'unmanned vehicle', 'autonomous vehicle', 'autonomous vehicles', 'autonomous driving', 'autonomous drive', 'self-driving', 'slam', 'motion planning', 'gazebo', 'px4', 'mavlink', 'humanoid', 'manipulation', 'embodied ai', 'python robotics', 'robot dataflow', 'multibody dynamics'],
  },
  {
    key: 'hardware', title: 'Hardware & semiconductors', hook: 'Chips, boards, FPGAs and firmware: open source down to the silicon.',
    from: '#475569', to: '#f59e0b', ink: '#92400e',
    slugs: ['free-and-open-source-silicon-foundation', 'the-openroad-initiative', 'micro-electronics-research-lab-uitu', 'beagleboardorg', 'lowrisc', 'chips-alliance', 'apertus-association'],
    words: ['open hardware', 'open-hardware', 'hardware design', 'fpga', 'verilog', 'systemverilog', 'vhdl', 'chisel', 'risc-v', 'riscv', 'chip design', 'asic', 'asic design', 'eda', 'open eda', 'electronic design tools', 'electronic design automation', 'digital logic design', 'microcontroller', 'microcontrollers', 'arduino', 'pcb', 'silicon', 'system on chip', 'processor', 'firmware', 'bootloader', 'uefi', '3d printing'],
  },

  {
    key: 'learn', title: 'Learn-to-code & education', hook: 'Build the apps that teach the next kid to code.',
    from: '#16a34a', to: '#84cc16', ink: '#15803d',
    slugs: ['sugar-labs', 'processing-foundation', 'mit-app-inventor', 'international-catrobat-association', 'circuitverseorg', 'omegaup', 'jderobot', 'submitty', 'oppia-foundation', 'learning-equality', 'learning-unlimited', 'scala-center', 'ankidroid', 'sagemath', 'kiwix'],
    words: ['education', 'edtech', 'learning platform', 'e-learning', 'elearning', 'teaching', 'pedagogy', 'visual programming', 'children', 'kids', 'students', 'school', 'schools', 'flashcards', 'courses', 'mooc', 'lms'],
  },
  {
    key: 'lang', title: 'Programming languages', hook: 'Python, Swift, Kotlin, Rust, Julia … work on the language itself.',
    from: '#0f172a', to: '#475569', ink: '#334155',
    categories: ['Programming languages'],
    // Languages by name only: nearly every organisation lists Python or Rust among its technologies.
    words: ['compiler', 'compilers', 'interpreter', 'interpreters', 'programming language', 'programming languages', 'language server', 'type checker', 'type system', 'virtual machine', 'virtual machines', 'jit', 'standard library', 'standard libraries', 'webassembly', 'wasm runtime'],
    names: ['python', 'swift', 'kotlin', 'rust', 'julia', 'haskell', 'haskell.org', 'ruby', 'dart', 'scala', 'fortran', 'fortran-lang', 'lua', 'lablua', 'perl', 'raku', 'ocaml', 'elixir', 'erlang', 'zig', 'go', 'golang', 'typescript', 'javascript', 'node.js', 'php', 'java', 'openjdk', 'clojure', 'racket', 'nim', 'crystal', 'gleam', 'pharo', 'smalltalk', 'llvm', 'gcc', 'mono', '.net', 'r', 'typelevel', 'd'],
  },
  {
    key: 'cloud', title: 'DevOps & cloud', hook: 'Kubernetes, containers, CI and the infrastructure the internet runs on.',
    from: '#0ea5e9', to: '#6366f1', ink: '#0369a1',
    categories: ['Infrastructure and cloud'],
    programs: ['cncf'],
    words: ['kubernetes', 'k8s', 'cloud', 'cloud native', 'cloud-native', 'devops', 'containers', 'container', 'docker', 'ci/cd', 'continuous integration', 'microservices', 'service mesh', 'serverless', 'observability', 'monitoring', 'virtualization', 'platform engineering', 'gitops', 'terraform', 'cncf', 'cloud native computing foundation', 'lf networking', 'kubernetes operator', 'service proxy'],
  },
  {
    key: 'ai', title: 'AI & machine learning', hook: 'Models, agents, computer vision and the libraries behind them.',
    from: '#9333ea', to: '#2563eb', ink: '#7e22ce',
    categories: ['Artificial Intelligence'],
    words: ['machine learning', 'machine-learning', 'deep learning', 'artificial intelligence', 'ai', 'ai/ml', 'ml', 'llm', 'llms', 'genai', 'generative ai', 'nlp', 'natural language processing', 'computer vision', 'neural networks', 'reinforcement learning', 'agents', 'ai agent', 'pytorch', 'tensorflow', 'keras', 'jax', 'lf ai', 'lf ai & data', 'genai'],
  },
  {
    key: 'security', title: 'Cybersecurity', hook: 'Find bugs before attackers do. Cryptography, fuzzing, privacy.',
    from: '#dc2626', to: '#1f2937', ink: '#b91c1c',
    categories: ['Security'],
    words: ['security', 'cybersecurity', 'cryptography', 'privacy', 'fuzzing', 'malware', 'reverse engineering', 'vulnerability', 'vulnerabilities', 'authentication', 'encryption', 'tls', 'ssh', 'vpn', 'tor', 'forensics', 'application security', 'supply chain', 'openssf', 'open source security foundation', 'attestation', 'sbom'],
  },
  {
    key: 'science', title: 'Science & research', hook: 'Physics, chemistry, biology, climate: the software behind discoveries.',
    from: '#0d9488', to: '#2563eb', ink: '#0f766e',
    categories: ['Science and medicine'],
    words: ['science', 'scientific computing', 'open science', 'physics', 'particle physics', 'chemistry', 'computational chemistry', 'quantum chemistry', 'biology', 'computational biology', 'bioinformatics', 'genomics', 'neuroscience', 'ecology', 'climate', 'climate science', 'earth science', 'oceanography', 'geophysics', 'materials science', 'molecular dynamics', 'simulation', 'research', 'research software', 'energy', 'lf energy', 'neuroinformatics'],
  },
  {
    key: 'space', title: 'Stars & galaxies', hook: 'Telescopes, satellites, the Sun and the universe, in code.',
    from: '#1e1b4b', to: '#7c3aed', ink: '#4338ca',
    slugs: ['openastronomy', 'tardis-rt-collaboration', 'librecube-initiative', 'mcgill-space-institute', 'aerospaceresearchnet', 'project-panoptes'],
    words: ['astronomy', 'astrophysics', 'astropy', 'space', 'space exploration', 'satellite', 'satellites', 'aerospace', 'spacecraft', 'telescope', 'telescopes', 'solar physics', 'heliophysics', 'cosmology', 'galaxies', 'galaxy', 'stars', 'exoplanets', 'planetary science', 'high energy astrophysics', 'radio astronomy', 'planetarium', 'orbital mechanics', 'supernovae'],
    names: ['astropy', 'sunpy', 'stellarium', 'kstars', 'openastronomy', 'astronomy', 'astro', 'space', 'panoptes', 'poliastro', 'gnss-sdr'],
  },
  {
    key: 'health', title: 'Medicine & health', hook: 'Hospitals, medical imaging, drug discovery and public health tools.',
    from: '#e11d48', to: '#14b8a6', ink: '#be123c',
    words: ['medicine', 'medical', 'medical imaging', 'healthcare', 'health', 'ehealth', 'mhealth', 'public health', 'global health', 'clinical', 'hospital', 'radiology', 'dicom', 'electronic medical records', 'emr', 'ehr', 'telemedicine', 'drug discovery', 'cancer', 'epidemiology', 'malaria', 'precision medicine', 'neuronavigation', 'perfusion imaging', 'disease', 'laboratory information'],
    names: ['openmrs', 'librehealth', 'openelis', 'malariagen', 'invesalius'],
  },
  {
    key: 'math', title: 'Maths & statistics', hook: 'Algebra, geometry, statistics and the numbers behind everything.',
    from: '#4f46e5', to: '#a855f7', ink: '#4338ca',
    words: ['mathematics', 'math', 'maths', 'statistics', 'statistical computing', 'numerical computation', 'numerical methods', 'numerical computing', 'linear algebra', 'computer algebra', 'symbolic computation', 'symbolic mathematics', 'geometry', 'computational geometry', 'geometry processing', 'optimization', 'probability', 'probabilistic programming', 'bayesian', 'bayesian statistics', 'differential equations', 'number theory', 'combinatorics', 'game theory', 'matlab'],
    names: ['sympy', 'sagemath', 'sage', 'octave', 'geomscale', 'scilab', 'stdlib', 'cgal', 'statsmodels', 'gambit'],
  },

  {
    key: 'data', title: 'Data & databases', hook: 'Databases, query engines, data pipelines and analytics.',
    from: '#ca8a04', to: '#ea580c', ink: '#a16207',
    categories: ['Data'],
    words: ['database', 'databases', 'sql', 'nosql', 'big data', 'data science', 'analytics', 'data analysis', 'data visualization', 'visualization', 'etl', 'data engineering', 'open data', 'search engine', 'olap', 'dataframe'],
  },
  {
    key: 'web', title: 'Web & apps', hook: 'Websites, mobile apps and the frameworks people build them with.',
    from: '#2563eb', to: '#22c55e', ink: '#1d4ed8',
    categories: ['Web', 'End user applications'],
    words: ['web', 'web development', 'frontend', 'backend', 'javascript', 'typescript', 'react', 'node.js', 'nodejs', 'django', 'flutter', 'android', 'ios', 'mobile', 'mobile apps', 'browser', 'cms', 'pwa', 'api', 'apps'],
  },
  {
    key: 'os', title: 'Operating systems & low-level', hook: 'Kernels, drivers, file systems and the code closest to the metal.',
    from: '#334155', to: '#0ea5e9', ink: '#1e293b',
    categories: ['Operating systems'],
    words: ['operating system', 'operating systems', 'kernel', 'linux', 'linux kernel', 'mainframe', 'open mainframe project', 'z/os', 'bsd', 'unix', 'drivers', 'filesystem', 'filesystems', 'file systems', 'bootloader', 'systems programming', 'low-level', 'rtos', 'hypervisor', 'packaging', 'distribution'],
  },
  {
    key: 'devtools', title: 'Developer tools', hook: 'Git, testing, build systems, linters: tools for other developers.',
    from: '#4f46e5', to: '#0d9488', ink: '#4338ca',
    categories: ['Development tools'],
    words: ['developer tools', 'development tools', 'devtools', 'git', 'testing', 'test automation', 'build system', 'build tools', 'static analysis', 'linter', 'debugging', 'debugger', 'code review', 'package manager', 'documentation', 'cli', 'terminal', 'api testing'],
  },
  {
    key: 'maps', title: 'Maps & geospatial', hook: 'Maps, GPS, satellites and where-things-are data.',
    from: '#059669', to: '#0284c7', ink: '#047857',
    words: ['gis', 'geospatial', 'maps', 'mapping', 'geodata', 'openstreetmap', 'geolocation', 'gnss', 'gps', 'navigation', 'routing', 'earth observation', 'remote sensing', 'transit'],
  },
  {
    key: 'social', title: 'Chat & community', hook: 'Chat, video calls, forums and tools that bring people together.',
    from: '#f43f5e', to: '#f59e0b', ink: '#e11d48',
    categories: ['Social and communication'],
    words: ['chat', 'messaging', 'communication', 'video conferencing', 'social', 'social network', 'social media', 'forum', 'email', 'mailing list', 'matrix', 'webrtc', 'collaboration', 'community', 'nonprofit', 'humanitarian', 'accessibility'],
  },
  {
    key: 'chain', title: 'Blockchain & fintech', hook: 'Bitcoin, Lightning, ledgers and open money tools.',
    from: '#f97316', to: '#eab308', ink: '#c2410c',
    programs: ['sob', 'lfdt'],
    words: ['blockchain', 'bitcoin', 'lightning', 'cryptocurrency', 'ethereum', 'web3', 'ledger', 'distributed ledger', 'smart contracts', 'fintech', 'payments', 'banking', 'finance', 'financial inclusion', 'hyperledger', 'lf decentralized trust', 'hyperledger foundation', 'decentralized identity', 'did'],
  },
  {
    key: 'other', title: 'Everything else', hook: 'Organisations that fit none of the themes above.',
    from: '#64748b', to: '#94a3b8', ink: '#475569',
  },
];

export const THEME_KEYS: ReadonlySet<string> = new Set(ORG_THEMES.map((t) => t.key));

/** Lower-case words and phrases, split on anything but letters, digits and . + # / -. */
function wordsOf(text: string): Set<string> {
  const out = new Set<string>();
  const tokens = text.toLowerCase().split(/[^a-z0-9.+#/-]+/).filter(Boolean).map((t) => t.replace(/^[.-]+|[.-]+$/g, ''));
  for (let i = 0; i < tokens.length; i++) {
    out.add(tokens[i]);
    if (i + 1 < tokens.length) out.add(`${tokens[i]} ${tokens[i + 1]}`);
    if (i + 2 < tokens.length) out.add(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`);
  }
  return out;
}

const SINGLE_WORDS: Record<string, Set<string>> = Object.fromEntries(ORG_THEMES.map((t) => [t.key, new Set(t.words ?? [])]));
// Short, ambiguous words only count as a topic or technology, never in free text ("r", "ai", "ci", "ide" …).
const TAG_ONLY = new Set(['stars', 'astro', 'galaxy', 'processor', 'sage', 'emr', 'ehr', 'disease', 'energy', 'optimization', 'geometry', 'probability', 'manipulation', 'r', 'ai', 'ml', 'ide', 'ros', 'api', 'apps', 'web', 'cli', 'git', 'tor', 'ssh', 'tls', 'vpn', 'jit', 'eda', 'jax', 'dj', 'matrix', 'email', 'space', 'social', 'community', 'research', 'transit', 'routing', 'navigation', 'agents', 'distribution', 'packaging', 'terminal', 'chess', 'forum', 'game', 'sound', 'health', 'math', 'cloud', 'container', 'testing', 'documentation', 'apps', 'mobile', 'react', 'javascript', 'typescript', 'android', 'ios', 'flutter', 'django', 'finance', 'payments', 'banking', 'chat', 'collaboration', 'simulation', 'statistics', 'visualization', 'storage', 'kids', 'school', 'students', 'children', 'robot', 'robots', 'drone', 'hardware', 'space', 'satellite', 'linux'])

const WEB_LANGS = new Set(['javascript', 'typescript', 'html', 'css', 'scss', 'vue', 'svelte', 'php', 'astro', 'mdx']);

/** The themes one organisation belongs to; "other" when none matches. A
 *  sub-organisation with no theme of its own takes its umbrella's (except
 *  Programming languages: JuliaHealth is not a language). */
export function themesOf(card: OrgCard, meta?: GsocOrg, lookup?: (slug: string) => GsocOrg | undefined, mainLanguage?: string): ThemeKey[] {
  const own = match(card, meta);
  if (own.length) return own;
  // Nothing else to go on: code mostly in a web language is a web project.
  if (mainLanguage && WEB_LANGS.has(mainLanguage.toLowerCase()) && !card.via?.length) return ['web'];
  if (!lookup || !card.via?.length) return ['other'];
  const inherited = new Set<ThemeKey>();
  for (const v of card.via) {
    const m = lookup(v.slug);
    if (m) for (const k of match({ ...card, name: '', description: '', gsocSlug: v.slug, gsocSlugByYear: undefined, programs: [], via: undefined }, m)) if (k !== 'lang') inherited.add(k);
  }
  return inherited.size ? [...inherited] : ['other'];
}

function match(card: OrgCard, meta?: GsocOrg): ThemeKey[] {
  const tags = wordsOf([...(meta?.topics ?? []), ...(meta?.technologies ?? []), ...(card.lfx?.skills ?? [])].join(' , '));
  const free = wordsOf([card.name, card.description ?? '', meta?.name ?? '', meta?.description ?? '', ...(card.lfx?.orgs ?? []), ...(card.lfx?.recent ?? []).map((r) => r.name)].join(' '));
  const name = new Set([card.name, meta?.name ?? ''].join(' ').toLowerCase().split(/[^a-z0-9.+#-]+/).filter(Boolean));
  const slugs = new Set([card.gsocSlug, ...Object.values(card.gsocSlugByYear ?? {})].filter(Boolean) as string[]);
  const out: ThemeKey[] = [];
  for (const t of ORG_THEMES) {
    if (t.key === 'other') continue;
    const hit =
      (t.slugs ?? []).some((s) => slugs.has(s)) ||
      (!!meta && (t.categories ?? []).includes(meta.category)) ||
      (t.programs ?? []).some((p) => card.programs.includes(p)) ||
      (t.names ?? []).some((w) => name.has(w)) ||
      [...SINGLE_WORDS[t.key]].some((w) => tags.has(w) || (!TAG_ONLY.has(w) && free.has(w)));
    if (hit) out.push(t.key);
  }
  return out;
}
