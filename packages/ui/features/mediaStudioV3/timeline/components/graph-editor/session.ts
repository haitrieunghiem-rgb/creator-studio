/** Barrel — public API giữ nguyên; logic tách session.types / sessionResolve / sessionCurves. */
export type {
	GraphEditorUnavailableReason,
	GraphEditorComponentOption,
	GraphEditorResolvedSegment,
	GraphEditorUnavailableState,
	GraphEditorReadyState,
	GraphEditorSelectionState,
	GraphEditorCurvePatch,
} from "./session.types";

export { resolveGraphEditorSelectionState } from "./sessionResolve";

export {
	buildGraphEditorCurvePatches,
	applyGraphEditorCurvePreview,
} from "./sessionCurves";
