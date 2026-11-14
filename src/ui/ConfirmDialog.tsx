import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { useModalFocus } from './useModalFocus';

interface DialogProps {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm(): void;
  onCancel(): void;
}

export function ConfirmDialog({
  open,
  ...props
}: DialogProps & { open: boolean }) {
  return open ? <Dialog {...props} /> : null;
}

function Dialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: DialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, onCancel);

  return createPortal(
    <>
      <div
        data-testid="confirm-scrim"
        aria-hidden="true"
        onClick={onCancel}
        className="fixed inset-0 z-20 bg-ink/40"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="fixed top-1/2 left-1/2 z-30 flex w-[calc(100%-48px)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-card bg-surface p-6 shadow-card"
      >
        <div className="flex flex-col gap-1.5">
          <h2
            id="confirm-title"
            tabIndex={-1}
            className="text-[20px] font-extrabold tracking-[-0.02em] outline-none"
          >
            {title}
          </h2>
          <p className="text-[14px] leading-[1.45] text-muted">{body}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-12 rounded-control bg-surface text-[15px] font-bold text-primary shadow-button"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-12 rounded-control bg-primary text-[15px] font-bold text-on-primary shadow-cta"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
