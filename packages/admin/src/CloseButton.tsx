import { useState } from 'react';

/** How long a first press stays armed. */
const ARMED_MS = 3000;

/** Closing asks once more: a second press within a few seconds does it. */
export function CloseButton({ label, onClose }: { label: string; onClose: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        if (armed) onClose();
        else {
          setArmed(true);
          window.setTimeout(() => setArmed(false), ARMED_MS);
        }
      }}
      className={`rounded-md border px-2.5 py-1 font-mono text-[11px] uppercase transition ${
        armed
          ? 'border-onair bg-onair text-room'
          : 'border-line text-muted hover:border-onair hover:text-onair'
      }`}
    >
      {armed ? 'Sure?' : label}
    </button>
  );
}
