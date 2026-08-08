import type { ReactNode } from "react";
import { cn } from "@v3/utils/ui";

export function ExportOptionList({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<div className={cn("studio-export-option-list flex flex-col gap-1.5", className)}>
			{children}
		</div>
	);
}

export function ExportOptionRow({
	selected,
	label,
	hint,
	onSelect,
}: {
	selected: boolean;
	label: string;
	hint?: string;
	onSelect: () => void;
}) {
	return (
		<button
			type="button"
			role="radio"
			aria-checked={selected}
			onClick={onSelect}
			className={cn(
				"studio-export-option studio-pressable flex w-full items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors",
				selected
					? "studio-export-option--selected border-[color-mix(in_srgb,var(--primary)_55%,var(--border))] bg-[var(--primary-muted)]"
					: "border-border bg-secondary hover:bg-accent",
			)}
		>
			{/* Radio chuẩn (chọn 1-trong-N): ring + chấm accent — bỏ dấu ✓ kiểu
			    checkbox không còn được dùng từ bản upstream. */}
			<span
				className={cn(
					"grid size-4 shrink-0 place-items-center rounded-full border transition-colors",
					selected ? "border-primary" : "border-muted-foreground/40",
				)}
				aria-hidden
			>
				<span
					className={cn(
						"size-2 rounded-full transition-transform duration-150",
						selected ? "scale-100 bg-primary" : "scale-0 bg-transparent",
					)}
				/>
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-kb-xs font-medium leading-snug text-foreground">
					{label}
				</span>
				{hint ? (
					<span className="mt-0.5 block text-kb-2xs leading-snug text-muted-foreground">
						{hint}
					</span>
				) : null}
			</span>
		</button>
	);
}

export function ExportToggleRow({
	checked,
	label,
	onToggle,
}: {
	checked: boolean;
	label: string;
	onToggle: (next: boolean) => void;
}) {
	return (
		<ExportOptionRow
			selected={checked}
			label={label}
			hint={checked ? "Đã bật" : "Tắt"}
			onSelect={() => onToggle(!checked)}
		/>
	);
}
