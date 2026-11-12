import type { ReactNode } from 'react';

export function HeaderBubble({
  height,
  children,
}: {
  height: 176 | 210;
  children: ReactNode;
}) {
  return (
    <header
      className={`flex flex-col gap-1.5 rounded-b-bubble bg-header pt-[calc(env(safe-area-inset-top)+16px)] pr-[calc(env(safe-area-inset-right)+28px)] pl-[calc(env(safe-area-inset-left)+28px)] shadow-bubble ${
        height === 176 ? 'min-h-[176px]' : 'min-h-[210px]'
      }`}
    >
      {children}
    </header>
  );
}
