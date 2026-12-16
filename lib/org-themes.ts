/**
 * lib/org-themes.ts
 *
 * "Find your theme": every organisation on the organisations page sorted into
 * themes by what you would build there (art, music, robots, languages, cloud …).
 * Themes are not guessed from keywords: each organisation was read on its own
 * website or GitHub page and given its best theme, plus a second only when it
 * is genuinely as much about both (data/org-themes.json, keyed by GitHub login).
 * An organisation not researched yet sits under "Not sorted yet".
 */
import type { OrgCard } from './org-explorer-types';
import researched from '@/data/org-themes.json';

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
}

export const ORG_THEMES: OrgTheme[] = [
  {
    key: 'arts', title: 'Arts & animation', hook: 'Paint, draw, model in 3D and animate. Build the tools artists use.',
    from: '#e11d48', to: '#f97316', ink: '#be123c',
  },
  {
    key: 'edit', title: 'Editing tools', hook: 'Photo, video, vector, document and code editors used every day.',
    from: '#2563eb', to: '#06b6d4', ink: '#1d4ed8',
  },
  {
    key: 'music', title: 'Music & audio', hook: 'DJ apps, synths, sound engines and music discovery.',
    from: '#7c3aed', to: '#ec4899', ink: '#6d28d9',
  },
  {
    key: 'games', title: 'Games', hook: 'Game engines, level editors and keeping classic games alive.',
    from: '#db2777', to: '#9333ea', ink: '#be185d',
  },
  {
    key: 'robot', title: 'Robotics & drones', hook: 'Robots, drones, rovers and self-driving: code that moves things.',
    from: '#f59e0b', to: '#ef4444', ink: '#b45309',
  },
  {
    key: 'hardware', title: 'Hardware & semiconductors', hook: 'Chips, boards, FPGAs and firmware: open source down to the silicon.',
    from: '#475569', to: '#f59e0b', ink: '#92400e',
  },

  {
    key: 'learn', title: 'Learn-to-code & education', hook: 'Build the apps that teach the next kid to code.',
    from: '#16a34a', to: '#84cc16', ink: '#15803d',
  },
  {
    key: 'lang', title: 'Programming languages', hook: 'Python, Swift, Kotlin, Rust, Julia … work on the language itself.',
    from: '#0f172a', to: '#475569', ink: '#334155',
    // Languages by name only: nearly every organisation lists Python or Rust among its technologies.
  },
  {
    key: 'cloud', title: 'DevOps & cloud', hook: 'Kubernetes, containers, CI and the infrastructure the internet runs on.',
    from: '#0ea5e9', to: '#6366f1', ink: '#0369a1',
  },
  {
    key: 'ai', title: 'AI & machine learning', hook: 'Models, agents, computer vision and the libraries behind them.',
    from: '#9333ea', to: '#2563eb', ink: '#7e22ce',
  },
  {
    key: 'security', title: 'Cybersecurity', hook: 'Find bugs before attackers do. Cryptography, fuzzing, privacy.',
    from: '#dc2626', to: '#1f2937', ink: '#b91c1c',
  },
  {
    key: 'science', title: 'Science & research', hook: 'Physics, chemistry, biology, climate: the software behind discoveries.',
    from: '#0d9488', to: '#2563eb', ink: '#0f766e',
  },
  {
    key: 'space', title: 'Stars & galaxies', hook: 'Telescopes, satellites, the Sun and the universe, in code.',
    from: '#1e1b4b', to: '#7c3aed', ink: '#4338ca',
  },
  {
    key: 'health', title: 'Medicine & health', hook: 'Hospitals, medical imaging, drug discovery and public health tools.',
    from: '#e11d48', to: '#14b8a6', ink: '#be123c',
  },
  {
    key: 'math', title: 'Maths & statistics', hook: 'Algebra, geometry, statistics and the numbers behind everything.',
    from: '#4f46e5', to: '#a855f7', ink: '#4338ca',
  },

  {
    key: 'data', title: 'Data & databases', hook: 'Databases, query engines, data pipelines and analytics.',
    from: '#ca8a04', to: '#ea580c', ink: '#a16207',
  },
  {
    key: 'web', title: 'Web & apps', hook: 'Websites, mobile apps and the frameworks people build them with.',
    from: '#2563eb', to: '#22c55e', ink: '#1d4ed8',
  },
  {
    key: 'os', title: 'Operating systems & low-level', hook: 'Kernels, drivers, file systems and the code closest to the metal.',
    from: '#334155', to: '#0ea5e9', ink: '#1e293b',
  },
  {
    key: 'devtools', title: 'Developer tools', hook: 'Git, testing, build systems, linters: tools for other developers.',
    from: '#4f46e5', to: '#0d9488', ink: '#4338ca',
  },
  {
    key: 'maps', title: 'Maps & geospatial', hook: 'Maps, GPS, satellites and where-things-are data.',
    from: '#059669', to: '#0284c7', ink: '#047857',
  },
  {
    key: 'social', title: 'Chat & community', hook: 'Chat, video calls, forums and tools that bring people together.',
    from: '#f43f5e', to: '#f59e0b', ink: '#e11d48',
  },
  {
    key: 'chain', title: 'Blockchain & fintech', hook: 'Bitcoin, Lightning, ledgers and open money tools.',
    from: '#f97316', to: '#eab308', ink: '#c2410c',
  },
  {
    key: 'other', title: 'Not sorted yet', hook: 'Organisations we could not check yet, or that fit none of the themes above.',
    from: '#64748b', to: '#94a3b8', ink: '#475569',
  },
];

export const THEME_KEYS: ReadonlySet<string> = new Set(ORG_THEMES.map((t) => t.key));

const THEMES_BY_LOGIN = researched as Record<string, ThemeKey[]>;

/** The researched themes of one organisation, best first; "other" when it has none yet. */
export function themesOf(card: Pick<OrgCard, 'login'>): ThemeKey[] {
  const picked = THEMES_BY_LOGIN[card.login.toLowerCase()];
  return picked?.length ? picked : ['other'];
}
