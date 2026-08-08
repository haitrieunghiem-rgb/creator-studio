import type { RefObject } from "react";
import type { PreviewViewportContextValue } from "./preview-viewport-context";

interface PreviewViewportSceneProps {
	viewportRef: RefObject<HTMLDivElement | null>;
	canvasMountRef: RefObject<HTMLDivElement | null>;
	viewport: Pick<
		PreviewViewportContextValue,
		"sceneLeft" | "sceneTop" | "sceneWidth" | "sceneHeight"
	>;
	backgroundColor: string | undefined;
	children?: React.ReactNode;
}

/** Khung viewport + canvas mount — tách khỏi interaction overlay. */
export function PreviewViewportScene({
	viewportRef,
	canvasMountRef,
	viewport,
	backgroundColor,
	children,
}: PreviewViewportSceneProps) {
	return (
		<div
			ref={viewportRef}
			className="studio-preview-viewport relative flex size-full min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden"
		>
			<div
				ref={canvasMountRef}
				className="absolute block"
				style={{
					left: viewport.sceneLeft,
					top: viewport.sceneTop,
					width: viewport.sceneWidth,
					height: viewport.sceneHeight,
					background: backgroundColor,
				}}
			/>
			{children}
		</div>
	);
}
