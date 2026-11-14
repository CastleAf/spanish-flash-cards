import type { ReactNode } from 'react';

/**
 * The bubble is a background of `height` plus the top safe area. The content
 * stays in normal flow and may overflow it, so the next block (e.g. the stats
 * panel, which must be `relative`) overlaps the bubble's lower edge.
 */
export function HeaderBubble({
  height,
  children,
}: {
  height: 112 | 176 | 182 | 210;
  children: ReactNode;
}) {
  return (
    <header className="relative flex flex-col gap-1.5 pt-[calc(env(safe-area-inset-top)+48px)] pr-[calc(env(safe-area-inset-right)+28px)] pl-[calc(env(safe-area-inset-left)+28px)]">
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 rounded-b-bubble bg-header shadow-bubble ${
          height === 112
            ? 'h-[calc(112px+env(safe-area-inset-top))]'
            : height === 176
              ? 'h-[calc(176px+env(safe-area-inset-top))]'
              : height === 182
                ? 'h-[calc(182px+env(safe-area-inset-top))]'
                : 'h-[calc(210px+env(safe-area-inset-top))]'
        }`}
      />
      <div className="relative flex flex-col gap-1.5">{children}</div>
    </header>
  );
}
