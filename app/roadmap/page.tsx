import { ROADMAPS } from '@/lib/roadmap';
import { DEADLINES } from '@/lib/deadlines';
import { getDeadlineChips } from '@/lib/kv-deadlines';
import RoadmapView from './RoadmapView';

export const metadata = {
  title: 'Roadmap — Opensource Tracker NST',
  description: 'Every step from finding an organisation to becoming a mentee, for GSoC, LFX and Outreachy, with this cycle\'s dates and your own progress.',
};
// Rendered on every request so the dates are the ones edited under
// Admin → Chips, the same as the postcard and the programs page.
export const dynamic = 'force-dynamic';

export default async function RoadmapPage() {
  const stored = await getDeadlineChips();
  // A programme with no stored chip yet falls back to the one in code.
  const chips = [...stored, ...DEADLINES.filter((d) => !stored.some((s) => s.id === d.id))];
  return <RoadmapView roadmaps={ROADMAPS} chips={chips} />;
}
