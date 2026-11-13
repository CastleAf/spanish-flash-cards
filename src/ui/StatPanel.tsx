export interface StatItem {
  value: string;
  label: string;
  tone: 'primary' | 'accent' | 'ink';
}

const TONE = {
  primary: 'text-primary',
  accent: 'text-accent-deep',
  ink: 'text-ink',
} as const;

export function StatPanel({
  items,
}: {
  items: [StatItem, StatItem, StatItem];
}) {
  return (
    <div className="grid grid-cols-3 rounded-panel bg-surface px-2 py-[22px] shadow-card">
      {items.map((item, i) => (
        <div
          key={item.label}
          role="group"
          aria-label={item.label}
          className={`flex min-w-0 flex-col items-center gap-0.5 ${i === 1 ? 'border-x border-line' : ''}`}
        >
          <span
            className={`text-[30px] font-extrabold tracking-[-0.02em] ${TONE[item.tone]}`}
          >
            {item.value}
          </span>
          <span className="text-[13px] font-semibold text-muted">
            {item.label}
          </span>
        </div>
      ))}
    </div>
  );
}
