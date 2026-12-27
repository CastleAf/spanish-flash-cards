import type { ReactNode } from 'react';
import { TAB_BAR_SPACE } from '../../ui/TabBar';
import type { Section } from './content';

export const SHELL = `flex min-h-dvh flex-col bg-bg pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-ink ${TAB_BAR_SPACE}`;

/** English text with its _Spanish_ parts marked as such. */
function Mixed({ text }: { text: string }) {
  return text.split('_').map((part, i) =>
    i % 2 ? (
      <span key={i} lang="es" className="font-bold">
        {/* A word joiner keeps endings such as -ir on one line. */}
        {part.replaceAll('-', '-\u2060')}
      </span>
    ) : (
      part
    ),
  );
}

export function SectionBody({ text = [], rows = [] }: Section) {
  return (
    <>
      {text.map((t) => (
        <p key={t} className="text-[14px] leading-[1.5]">
          <Mixed text={t} />
        </p>
      ))}
      {rows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rows.map(([es, en]) => (
            <li
              key={es}
              className="flex flex-col border-l-2 border-line pl-3 leading-[1.4]"
            >
              <span lang="es" className="text-[15px] font-bold">
                {es}
              </span>
              <span className="text-[13px] text-muted">{en}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function Panel({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-streak bg-surface px-[18px] py-4 shadow-button">
      {children}
    </section>
  );
}
