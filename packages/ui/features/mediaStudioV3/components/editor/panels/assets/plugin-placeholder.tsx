import { StudioEmptyCore } from "@v3/components/studio/StudioDeepStates";

export function PluginPlaceholder({ label }: { label: string }) {
	return (
		<div className="flex h-full flex-col items-center justify-center bg-background p-6">
			<StudioEmptyCore
				icon={<span className="text-lg text-primary">···</span>}
				label={label}
				meta="Sắp có"
			/>
		</div>
	);
}
