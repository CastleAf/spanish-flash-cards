import { useEffect, useRef, type RefObject } from 'react';

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * For a modal that is mounted only while open: focuses its heading, keeps Tab
 * and Shift+Tab between its first and last tabbable elements, closes on
 * Escape, and gives focus back to the opener on unmount.
 */
export function useModalFocus(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('h1, h2, h3')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const stops = [...ref.current.querySelectorAll<HTMLElement>(TABBABLE)];
      const first = stops[0];
      const last = stops.at(-1);
      if (!first || !last) return;
      const active = document.activeElement as HTMLElement | null;
      // The heading holds focus on open but is not a Tab stop, so from it
      // (or anything else that is not a stop) both directions wrap too.
      const onStop = !!active && stops.includes(active);
      if (e.shiftKey && (active === first || !onStop)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !onStop)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [ref]);
}
