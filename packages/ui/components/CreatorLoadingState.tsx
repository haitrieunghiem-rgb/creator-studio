import { SkeletonLines } from './SkeletonLines';

type CreatorLoadingStateProps = {
  variant?: 'skeleton' | 'spinner-inline' | 'dots-text';
  count?: number;
  label?: string;
  className?: string;
};

export function CreatorLoadingState({
  variant = 'skeleton',
  count = 3,
  label = 'Đang nạp…',
  className = '',
}: CreatorLoadingStateProps) {
  if (variant === 'skeleton') {
    return <SkeletonLines count={count} className={className} />;
  }
  if (variant === 'spinner-inline') {
    return (
      <span
        className={`inline-flex items-center gap-2 text-kb-sm text-[var(--kb-text-muted)] ${className}`}
        aria-live="polite"
      >
        <span className="kb-shimmer inline-block h-3 w-3 rounded-full" />
        {label}
      </span>
    );
  }
  return (
    <span
      className={`creator-loading-dots inline-flex items-center gap-1 text-kb-sm text-[var(--kb-text-muted)] ${className}`}
      aria-live="polite"
    >
      {label}
    </span>
  );
}
