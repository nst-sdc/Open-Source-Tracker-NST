import { LogoMark } from './LogoMark';

/** The tracker's eye for a list that came up empty: it looks about for what is not there. */
export function EmptyEye({ searching = false }: { searching?: boolean }) {
  return (
    <span className="mx-auto mb-3 block h-16 w-16" aria-hidden="true">
      <LogoMark pet idle={searching ? 'scan' : 'glance'} far={260} className="logo-mark-mid h-16 w-16" label="" />
    </span>
  );
}
