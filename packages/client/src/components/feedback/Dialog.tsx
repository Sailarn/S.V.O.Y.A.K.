import type { ReactNode } from 'react';
import { Button } from '@/components/core/Button';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** A confirmation (handoff: `Dialog`) — what will change, and two ways out. `danger` for
 *  host actions that cannot be taken back. A bottom sheet on a phone, centred on a desk. */
export function Dialog({
  title,
  description,
  danger = false,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  description?: string;
  danger?: boolean;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  useEscapeKey(onCancel);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex justify-center desk:items-center phone:items-end"
    >
      <button
        type="button"
        aria-label={cancelLabel}
        className="absolute inset-0 bg-(--scrim)"
        onClick={onCancel}
      />
      <div className="relative flex w-full max-w-md flex-col gap-3 border border-line-strong bg-surface-2 p-4 shadow-3 desk:rounded-lg phone:rounded-t-lg">
        <h2 className="font-bold font-display text-lg tracking-display">{title}</h2>
        {description ? <p className="text-fg-secondary text-sm">{description}</p> : null}
        {children}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="lg" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'reject' : 'primary'} size="lg" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
