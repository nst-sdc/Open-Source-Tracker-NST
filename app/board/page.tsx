import { BoardClient } from './BoardClient';

export const metadata = { title: 'Issue Board — Opensource Tracker NST' };

/**
 * The workshop issue board: problems found in GSoC organisations' own
 * repositories and sites, for the cohort to claim and fix. Signed-in only;
 * the client asks /api/board, which answers 401 for everyone else.
 */
export default function BoardPage() {
  return <BoardClient />;
}
