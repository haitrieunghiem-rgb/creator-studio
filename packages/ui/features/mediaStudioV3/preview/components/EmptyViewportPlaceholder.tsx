import { Upload } from "@ui/icons/lucide";
import { useAssetsPanelStore } from "@v3/components/editor/panels/assets/assets-panel-store";
import { StudioEmptyCore } from "@v3/components/studio/StudioDeepStates";

interface Props {
	left: number;
	top: number;
	width: number;
	height: number;
	canvasWidth: number;
	canvasHeight: number;
}

function gcd(a: number, b: number): number {
	return b === 0 ? a : gcd(b, a % b);
}

function aspectRatioLabel(w: number, h: number): string {
	const g = gcd(w, h);
	const aw = w / g;
	const ah = h / g;
	if (aw <= 32 && ah <= 32) return `${aw}:${ah}`;
	return `${(w / h).toFixed(2)}:1`;
}

export function EmptyViewportPlaceholder({
	left,
	top,
	width,
	height,
	canvasWidth,
	canvasHeight,
}: Props) {
	const openToolsPanel = useAssetsPanelStore((s) => s.openToolsPanel);
	const aspect = aspectRatioLabel(canvasWidth, canvasHeight);

	return (
		<div
			className="absolute flex items-center justify-center pointer-events-none"
			style={{ left, top, width, height }}
		>
			<div className="pointer-events-auto">
				<StudioEmptyCore
					icon={<Upload className="size-6" strokeWidth={1.5} />}
					label="Thả media vào đây"
					meta={`${canvasWidth}×${canvasHeight} · ${aspect}`}
					action={
						<button
							type="button"
							className="studio-empty-core-link"
							onClick={() => openToolsPanel("media")}
						>
							Thư viện
						</button>
					}
				/>
			</div>
		</div>
	);
}
