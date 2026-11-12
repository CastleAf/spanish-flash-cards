import type { ReactNode } from 'react';

export function Button({
  variant,
  onClick,
  disabled,
  children,
  className = '',
}: {
  variant: 'primary' | 'secondary';
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const look =
    variant === 'primary'
      ? 'bg-primary text-on-primary shadow-cta'
      : 'bg-surface text-primary shadow-button';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex h-[58px] items-center justify-center gap-2 rounded-control text-[16px] font-bold transition-transform duration-[160ms] active:scale-[.96] disabled:opacity-50 motion-reduce:transition-none ${look} ${className}`}
    >
      {children}
    </button>
  );
}
