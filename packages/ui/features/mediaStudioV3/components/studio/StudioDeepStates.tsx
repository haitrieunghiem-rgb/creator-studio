import type { ReactNode } from "react";
import { cn } from "@v3/utils/ui";

export type StudioLoadVariant = "dots" | "ring";

export function StudioLoadIndicator({
	variant = "dots",
	size = "sm",
	className,
}: {
	variant?: StudioLoadVariant;
	size?: "sm" | "md";
	className?: string;
}) {
	if (variant === "ring") {
		return (
			<span
				className={cn(
					"studio-load-indicator studio-load-indicator--ring",
					size === "md" && "studio-load-indicator--ring-md",
					className,
				)}
				aria-hidden
			/>
		);
	}
	return (
		<span
			className={cn(
				"studio-load-indicator studio-load-indicator--dots",
				size === "md" && "studio-load-indicator--dots-md",
				className,
			)}
			aria-hidden
		>
			<span />
			<span />
			<span />
		</span>
	);
}

/** Empty / drop / loading — solid surfaces, minimal copy (studio design system). */
export function StudioEmptyCore({
	icon,
	label,
	meta,
	action,
	className,
}: {
	icon: ReactNode;
	label: string;
	meta?: string;
	action?: ReactNode;
	className?: string;
}) {
	return (
		<div className={cn("studio-empty-core", className)}>
			<div className="studio-empty-core-icon" aria-hidden>
				{icon}
			</div>
			<p className="studio-empty-core-title">{label}</p>
			{meta ? <p className="studio-empty-core-meta">{meta}</p> : null}
			{action}
		</div>
	);
}

export function StudioLoadingRow({
	label,
	className,
}: {
	label: string;
	className?: string;
}) {
	return (
		<div className={cn("studio-loading-row", className)} role="status" aria-live="polite">
			<StudioLoadIndicator variant="dots" size="sm" />
			<span>{label}</span>
		</div>
	);
}
