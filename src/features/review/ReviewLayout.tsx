import type { ReactNode } from 'react';

/**
 * One screen, no scrolling: the header bubble's 176 px (+ top safe area) at the
 * top, the footer 30 px (+ bottom safe area) from the bottom, and the card
 * centred in the space between, sized by `Card` to clamp(300px, space, 460px).
 */
export function ReviewLayout(props: {
  header: ReactNode;
  card: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-bg pr-[env(safe-area-inset-right)] pb-[calc(env(safe-area-inset-bottom)+30px)] pl-[env(safe-area-inset-left)] text-ink">
      {/* The bubble is taller than its content: keep the card below it. */}
      <div className="h-[calc(176px+env(safe-area-inset-top))] shrink-0">
        {props.header}
      </div>
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0 py-2">{props.card}</div>
      </div>
      <div className="relative shrink-0 px-6">{props.footer}</div>
    </main>
  );
}
