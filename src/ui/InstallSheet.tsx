import { useEffect, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

const STEPS = [
  {
    bold: 'Tap Share',
    rest: "in Safari's toolbar (the square with an arrow).",
  },
  {
    bold: 'Choose “Add to Home Screen”.',
    rest: "Scroll down the list if you don't see it.",
  },
  { bold: 'Tap Add,', rest: 'then open Flashcards from your Home Screen.' },
];

export function InstallSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose(): void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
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
        data-testid="install-scrim"
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-20 bg-ink/40"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        onKeyDown={trap}
        className="fixed right-0 bottom-0 left-0 z-30 flex flex-col gap-[18px] rounded-t-card bg-surface px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+34px)] shadow-card"
      >
        <span
          aria-hidden="true"
          className="h-[5px] w-10 self-center rounded-full bg-line"
        />
        <div className="flex flex-col gap-1.5">
          <h2
            id="install-title"
            ref={headingRef}
            tabIndex={-1}
            className="text-[22px] font-extrabold tracking-[-0.02em] outline-none"
          >
            Add to your Home Screen
          </h2>
          <p className="text-[14px] leading-[1.45] text-muted">
            Installed, the app works offline and your progress is kept safer.
            Safari has no install button, so it takes three taps:
          </p>
        </div>
        <ol className="flex flex-col gap-[18px]">
          {STEPS.map((s, i) => (
            <li key={s.bold} className="flex items-center gap-3.5">
              <span
                aria-hidden="true"
                className="flex size-10 flex-none items-center justify-center rounded-[14px] bg-primary-soft text-[15px] font-extrabold text-primary"
              >
                {i + 1}
              </span>
              <span className="text-[15px] leading-[1.4]">
                <span className="font-extrabold">{s.bold}</span> {s.rest}
              </span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="h-[58px] rounded-control bg-primary text-[16px] font-bold text-on-primary shadow-cta"
        >
          Got it
        </button>
      </div>
    </>,
    document.body,
  );
}
