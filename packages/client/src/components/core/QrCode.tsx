import { useMemo } from 'react';
import { encode } from 'uqr';
import { cn } from '@/lib/cn';

/** A QR code for `value`, drawn crisp at any size: dark on light, whatever the theme, since
 *  that is what a phone camera reads. */
export function QrCode({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const { size, path } = useMemo(() => {
    const qr = encode(value, { ecc: 'M', border: 2 });
    const cells = qr.data.flatMap((row, y) =>
      row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')),
    );
    return { size: qr.size, path: cells.join('') };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={cn('rounded-md', className)}
    >
      <rect width={size} height={size} className="fill-ink-000" />
      <path d={path} className="fill-ink-1000" />
    </svg>
  );
}
