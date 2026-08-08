import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { Settings05Icon } from "@hugeicons/core-free-icons";
import { StudioEmptyCore } from "@v3/components/studio/StudioDeepStates";

export function EmptyView() {
	return (
		<div className="flex h-full flex-col items-center justify-center bg-card p-4">
			<StudioEmptyCore
				icon={
					<HugeiconsIcon
						icon={Settings05Icon}
						className="size-5 text-primary"
						strokeWidth={1.5}
					/>
				}
				label="Chọn clip trên timeline"
			/>
		</div>
	);
}
