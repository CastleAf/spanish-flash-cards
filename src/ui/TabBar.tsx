import type { ReactNode } from 'react';
import { NavLink } from 'react-router';

// Bar 54 + padding 12, plus the safe area and breathing room.
export const TAB_BAR_SPACE = 'pb-[calc(env(safe-area-inset-bottom)+90px)]';

const TABS: { to: string; label: string; end?: boolean; icon: ReactNode }[] = [
  {
    to: '/',
    label: 'Today',
    end: true,
    icon: (
      <>
        <rect x="5" y="4" width="14" height="16" rx="4" />
        <path d="M9 10h6M9 14h4" />
      </>
    ),
  },
  {
    to: '/words',
    label: 'Words',
    icon: <path d="M5 6h14M5 12h14M5 18h9" />,
  },
  {
    to: '/grammar',
    label: 'Grammar',
    icon: <path d="M4 6h7M4 12h7M4 18h7M15 6h5M15 12h5M15 18h5" />,
  },
  {
    to: '/stats',
    label: 'Stats',
    icon: <path d="M6 19v-6M12 19V5M18 19v-9" />,
  },
  {
    to: '/settings',
    label: 'Settings',
    icon: (
      <>
        <path d="M4 8h10M18 8h2M4 16h4M12 16h8" />
        <circle cx="16" cy="8" r="2" />
        <circle cx="10" cy="16" r="2" />
      </>
    ),
  },
];

export function TabBar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 gap-1 border-t border-line bg-surface pt-1.5 pr-[calc(env(safe-area-inset-right)+10px)] pb-[calc(env(safe-area-inset-bottom)+6px)] pl-[calc(env(safe-area-inset-left)+10px)]"
    >
      {TABS.map(({ to, label, end, icon }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex h-[54px] flex-col items-center justify-center gap-[3px] rounded-nav-item text-[12px] ${
              isActive
                ? 'bg-primary-soft font-extrabold text-primary'
                : 'font-semibold text-muted'
            }`
          }
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {icon}
          </svg>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
