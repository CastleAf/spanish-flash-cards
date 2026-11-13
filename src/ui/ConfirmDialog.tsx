import { useEffect, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm(): void;
  onCancel(): void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [open]);

  if (!open) return null;

  // Cycle Tab inside the dialog; the heading is focusable, so it is a stop.
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const stops =
      dialogRef.current?.querySelectorAll<HTMLElement>('h2, button');
    if (!stops?.length) return;
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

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
        onKeyDown={trap}
        className="fixed top-1/2 left-1/2 z-30 flex w-[calc(100%-48px)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-card bg-surface p-6 shadow-card"
      >
        <div className="flex flex-col gap-1.5">
          <h2
            id="confirm-title"
            ref={headingRef}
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
