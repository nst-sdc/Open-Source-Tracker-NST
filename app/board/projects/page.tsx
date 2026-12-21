import { ProjectsClient } from './ProjectsClient';

export const metadata = { title: 'Projects to continue — Opensource Tracker NST' };

/**
 * Finished GSoC projects as places to start: what was built, what the
 * contributor said is left, and how the repository treats outside pull
 * requests. Signed-in only and sealed with the board.
 */
export default function BoardProjectsPage() {
  return <ProjectsClient />;
}
