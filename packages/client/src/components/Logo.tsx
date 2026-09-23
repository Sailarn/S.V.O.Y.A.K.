import logoUrl from '@/assets/logo.png';
import logoSmallUrl from '@/assets/logo-small.png';
import { cn } from '@/lib/cn';

/** The game's own logo, the picture in place of the typed name: `bar` sits in a screen's
 *  top-left corner, `hero` heads the main menu. */
export function Logo({ size }: { size: 'bar' | 'hero' }) {
  return (
    <img
      src={size === 'bar' ? logoSmallUrl : logoUrl}
      alt="S.V.O.Y.A.K"
      draggable={false}
      className={cn(
        'block shrink-0 select-none object-contain',
        size === 'bar' ? 'h-6 w-auto phone:h-5' : 'h-auto desk:w-110 phone:w-[min(80vw,320px)]',
      )}
    />
  );
}
