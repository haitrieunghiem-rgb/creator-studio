/** Barrel — public API giữ nguyên; logic tách keyframeChannelOps / keyframeBindings / keyframeTrackOps. */
export {
	clampAnimationsToDuration,
	splitAnimationsAtTime,
} from "./keyframeSplit";

export { getChannel, setBindingComponentChannel, setChannel } from "./keyframeBindings";

export {
	cloneAnimations,
	removeElementKeyframe,
	retimeElementKeyframe,
	updateScalarKeyframeCurve,
	upsertPathKeyframe,
} from "./keyframeTrackOps";
