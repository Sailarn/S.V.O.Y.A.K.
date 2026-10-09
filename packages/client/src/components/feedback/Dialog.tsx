import type { ReactNode } from 'react';
import { Button } from '@/components/core/Button';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** A confirmation (handoff: `Dialog`) — what will change, and two ways out. `danger` for
 *  host actions that cannot be taken back. A bottom sheet on a phone, centred on a desk. */
export function Dialog({
  title,
  description,
  danger = false,
  confirmLabel,
  cancelLabel,
  alternative,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  description?: string;
  danger?: boolean;
  confirmLabel: string;
  cancelLabel: string;
  /** A third way out, set apart on the left: «Не зберігати» beside Save and Cancel. */
  alternative?: { label: string; onClick: () => void };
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
      <div
        className={cn(
          'relative flex w-full flex-col gap-3 border border-line-strong bg-surface-2 p-4 shadow-3 desk:rounded-lg phone:rounded-t-lg',
          // A third button needs the room to sit beside the other two.
          alternative ? 'max-w-xl' : 'max-w-md',
        )}
      >
        <h2 className="font-bold font-display text-lg tracking-display">{title}</h2>
        {description ? <p className="text-fg-secondary text-sm">{description}</p> : null}
        {children}
        <div className="flex flex-wrap justify-end gap-2">
          {alternative ? (
            <Button variant="danger" size="lg" className="mr-auto" onClick={alternative.onClick}>
              {alternative.label}
            </Button>
          ) : null}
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
