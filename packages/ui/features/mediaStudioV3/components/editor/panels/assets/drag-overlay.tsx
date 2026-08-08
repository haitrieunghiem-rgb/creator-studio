import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { UploadIcon } from "@hugeicons/core-free-icons";
import { StudioEmptyCore, StudioLoadingRow } from "@v3/components/studio/StudioDeepStates";
import { cn } from "@v3/utils/ui";

interface MediaDragOverlayProps {
	isVisible: boolean;
	isProcessing?: boolean;
	progress?: number;
	onClick?: () => void;
	label?: string;
	meta?: string;
}

export function MediaDragOverlay({
	isVisible,
	isProcessing = false,
	progress = 0,
	onClick,
	label = "Thả file hoặc bấm để chọn",
	meta = "Video · ảnh · âm thanh",
}: MediaDragOverlayProps) {
	if (!isVisible) return null;

	const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
		if (isProcessing || !onClick) return;
		event.preventDefault();
		event.stopPropagation();
		onClick();
	};

	return (
		<button
			className={cn(
				"studio-drop-zone flex min-h-[140px] w-full flex-col items-center justify-center p-6",
				isProcessing && "pointer-events-none",
			)}
			type="button"
			disabled={isProcessing || !onClick}
			onClick={handleClick}
		>
			{isProcessing ? (
				<div className="w-full max-w-xs space-y-2">
					<StudioLoadingRow label={`Đang nhập… ${progress}%`} />
					<div className="h-1.5 w-full overflow-hidden rounded-full border border-border bg-background">
						<div
							className="h-full rounded-full bg-primary transition-[width] duration-200"
							style={{ width: `${progress}%` }}
						/>
					</div>
				</div>
			) : (
				<StudioEmptyCore
					icon={
						<HugeiconsIcon icon={UploadIcon} className="size-5 text-primary" />
					}
					label={label}
					meta={meta}
				/>
			)}
		</button>
	);
}
