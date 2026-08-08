import { BaseNode } from "./base-node";
import type { Canvas2dPass, Effect, EffectPass } from "@v3/effects/types";
import type { Mask } from "@v3/masks/types";
import type { BlendMode, MediaContentFit, Transform } from "@v3/rendering";
import type { RetimeConfig, VisualElement } from "@v3/timeline";
import type { ImageCrop } from "@v3/image-editing/crop";

export interface VisualNodeParams {
	duration: number;
	timeOffset: number;
	trimStart: number;
	trimEnd: number;
	retime?: RetimeConfig;
	transform: Transform;
	animations?: VisualElement["animations"];
	opacity: number;
	blendMode?: BlendMode;
	effects?: Effect[];
	masks?: Mask[];
	/** Mặc định contain; Auto Edit / Short EDL dùng cover để khớp Remotion export. */
	contentFit?: MediaContentFit;
	/** Chỉ ImageNode dùng: vùng nguồn chuẩn hoá 0–1, crop không phá huỷ asset gốc. */
	crop?: ImageCrop;
}

export interface ResolvedVisualNodeState {
	localTime: number;
	transform: Transform;
	opacity: number;
	effectPasses: EffectPass[][];
	canvas2dPasses: Canvas2dPass[];
}

export interface ResolvedVisualSourceNodeState extends ResolvedVisualNodeState {
	source: CanvasImageSource;
	sourceWidth: number;
	sourceHeight: number;
}

export abstract class VisualNode<
	Params extends VisualNodeParams = VisualNodeParams,
	Resolved extends ResolvedVisualNodeState = ResolvedVisualNodeState,
> extends BaseNode<Params, Resolved> {}
