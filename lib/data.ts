import { readFileSync } from 'fs';
import { join } from 'path';
import type { EventItem } from './types';
export type { EventItem };

export interface Program {
  name: string;
  year?: number;
  org?: string;
  url?: string;
  /** Absent means 'program'. 'maintainer': holds a maintainer / committer
   *  role in an open source project (name = the project, org = the role). */
  kind?: 'program' | 'conference' | 'project' | 'maintainer' | 'ai-access';
}

export interface PersonEntry {
  github: string;
  name?: string;
  headline?: string;
  bookingUrl?: string;
  programs: Program[];
}

function readEntries(filename: string): PersonEntry[] {
  try {
    const content = readFileSync(join(process.cwd(), 'data', filename), 'utf-8');
    const data = JSON.parse(content);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export const getAchievers = () => readEntries('achievers.json');

// ─── Events ───────────────────────────────────────────────────────────────────

export function getEvents(): EventItem[] {
  try {
    const raw = readFileSync(join(process.cwd(), 'data', 'events.json'), 'utf-8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function getEntry(filename: string, username: string): PersonEntry | undefined {
  return readEntries(filename).find(
    (e) => e.github.toLowerCase() === username.toLowerCase()
  );
}

// ─── Program styling ──────────────────────────────────────────────────────────

interface ProgramMeta {
  label: string;
  color: string;
  bg: string;
  border: string;
  dot: string;
}

const PROGRAM_MAP: Record<string, ProgramMeta> = {
  'GSoC':               { label: 'Google Summer of Code',        color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    dot: 'bg-blue-400'    },
  'Summer of Bitcoin':  { label: 'Summer of Bitcoin',            color: 'text-orange-400',  bg: 'bg-orange-500/10',  border: 'border-orange-500/30',  dot: 'bg-orange-400'  },
  'ESoC':               { label: "EddieHub Summer of Code",      color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-red-500/30',     dot: 'bg-red-400'     },
  'Outreachy':          { label: 'Outreachy Internships',        color: 'text-green-400',   bg: 'bg-green-500/10',   border: 'border-green-500/30',   dot: 'bg-green-400'   },
  'LFX':                { label: 'Linux Foundation Mentorship',  color: 'text-violet-400',  bg: 'bg-violet-500/10',  border: 'border-violet-500/30',  dot: 'bg-violet-400'  },
  'MLH':                { label: 'Major League Hacking',         color: 'text-rose-400',    bg: 'bg-rose-500/10',    border: 'border-rose-500/30',    dot: 'bg-rose-400'    },
  'Hacktoberfest':      { label: 'Hacktoberfest',                color: 'text-pink-400',    bg: 'bg-pink-500/10',    border: 'border-pink-500/30',    dot: 'bg-pink-400'    },
  'openSUSE.Asia Summit': { label: 'openSUSE.Asia Summit',       color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', dot: 'bg-emerald-400' },
  'Claude for Open Source': { label: 'Claude for Open Source',    color: 'text-teal-500',    bg: 'bg-teal-500/10',    border: 'border-teal-500/30',    dot: 'bg-teal-400'    },
  'Codex for Open Source':  { label: 'Codex for Open Source',     color: 'text-teal-500',    bg: 'bg-teal-500/10',    border: 'border-teal-500/30',    dot: 'bg-teal-400'    },
  'Maintainer':         { label: 'Open source maintainer',        color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30',   dot: 'bg-amber-400'   },
};

/**
 * What a free AI subscription given for open source work would cost to buy,
 * shown so readers can see what the recognition is worth. List prices in US
 * dollars: Claude's top plan is $200 a month; ChatGPT Pro starts at $100 a
 * month and the programme does not say which tier, so that one is a floor.
 */
export const AI_ACCESS_WORTH: Record<string, { worth: string; what: string }> = {
  'Claude for Open Source': { worth: '$1,200', what: 'Six months of Claude\u2019s top plan, which costs $200 a month.' },
  'Codex for Open Source': { worth: '$600+', what: 'Six months of ChatGPT Pro, which costs from $100 a month, plus API credits.' },
};

/** Styling for a badge. A maintainer entry names the project, not a
 *  programme, so its kind picks the shared amber style and label. */
export function getProgramMeta(name: string, kind?: Program['kind']): ProgramMeta {
  if (kind === 'maintainer') return PROGRAM_MAP['Maintainer'];
  // An AI company not in the list above still gets the shared teal style.
  if (kind === 'ai-access') return PROGRAM_MAP[name] ?? { ...PROGRAM_MAP['Claude for Open Source'], label: name };
  return (
    PROGRAM_MAP[name] ?? {
      label: name,
      color: 'text-white/60',
      bg: 'bg-white/5',
      border: 'border-white/15',
      dot: 'bg-white/40',
    }
  );
}
