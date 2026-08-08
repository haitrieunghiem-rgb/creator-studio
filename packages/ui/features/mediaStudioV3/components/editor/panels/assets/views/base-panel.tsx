import { cn } from "@v3/utils/ui";

interface PanelViewProps extends React.HTMLAttributes<HTMLDivElement> {
	title?: string;
	actions?: React.ReactNode;
	children: React.ReactNode;
	contentClassName?: string;
	scrollClassName?: string;
	hideHeader?: boolean;
	ref?: React.Ref<HTMLDivElement>;
	onScroll?: React.UIEventHandler<HTMLDivElement>;
	scrollRef?: React.Ref<HTMLDivElement>;
}

export function PanelView({
	title,
	actions,
	children,
	className,
	contentClassName,
	scrollClassName,
	hideHeader = false,
	ref,
	onScroll,
	scrollRef,
	...rest
}: PanelViewProps) {
	return (
		<div
			className={cn("relative flex h-full flex-col", className)}
			ref={ref}
			{...rest}
		>
			{(!hideHeader || actions) && (
				<div className="studio-panel-toolbar flex h-9 shrink-0 items-center justify-between border-b border-border px-2">
					{!hideHeader && title ? (
						<span className="text-kb-xs font-medium text-muted-foreground">{title}</span>
					) : (
						<span />
					)}
					{actions}
				</div>
			)}
			<div
				className={cn(
					"scrollbar-thin size-full overflow-y-auto",
					hideHeader && !actions ? "pt-0" : "pt-0",
					scrollClassName,
				)}
				ref={scrollRef}
				onScroll={onScroll}
			>
				<div className={cn("w-full flex-1 px-2 py-2", contentClassName)}>
					{children}
				</div>
			</div>
		</div>
	);
}
