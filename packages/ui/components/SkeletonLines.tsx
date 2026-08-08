import React from 'react';

/**
 * Skeleton placeholder lines với shimmer animation. Dùng trong lúc AI đang
 * generate content (draft, suggestion...) để báo "loading có cảm giác".
 *
 * CSS keyframe `kb-shimmer` định nghĩa ở packages/ui/index.css.
 */
export function SkeletonLines({ count = 3, className = '' }: { count?: number; className?: string }) {
    const widths = ['w-full', 'w-[88%]', 'w-[72%]', 'w-[60%]', 'w-[80%]'];
    return (
        <div className={`space-y-2 ${className}`} aria-hidden>
            {Array.from({ length: count }).map((_, i) => (
                <div
                    key={i}
                    className={`kb-shimmer h-3 rounded-kb-chip ${widths[i % widths.length]}`}
                />
            ))}
        </div>
    );
}
