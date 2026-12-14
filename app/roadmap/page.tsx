import { ROADMAPS } from '@/lib/roadmap';
import RoadmapView from './RoadmapView';

export const metadata = {
  title: 'Roadmap — Opensource Tracker NST',
  description: 'Every step from finding an organisation to becoming a mentee, for GSoC, LFX and Outreachy, with this cycle\'s dates and your own progress.',
};

export default function RoadmapPage() {
  return <RoadmapView roadmaps={ROADMAPS} />;
}
