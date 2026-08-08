/**
 * Project export helpers for ProjectManager.
 */
import type { EditorCore } from "@v3/core";
import type { ExportOptions, ExportResult, ExportState } from "@v3/export";

export async function runProjectExport({
	editor,
	options,
	getExportCancelRequested,
	setExportCancelRequested,
	setExportState,
	getExportState,
	notify,
}: {
	editor: EditorCore;
	options: ExportOptions;
	getExportCancelRequested: () => boolean;
	setExportCancelRequested: (value: boolean) => void;
	setExportState: (state: ExportState) => void;
	getExportState: () => ExportState;
	notify: () => void;
}): Promise<ExportResult> {
	let reportedPercent = -1;
	setExportCancelRequested(false);
	setExportState({ isExporting: true, progress: 0, result: null });
	notify();

	const result = await editor.renderer.exportProject({
		options,
		onProgress: ({ progress }) => {
			// UI chỉ hiển thị phần trăm nguyên. Báo từng frame khiến toàn bộ
			// useEditor subscriber chạy lại hàng nghìn lần trong một lần export.
			const nextPercent = Math.min(100, Math.floor(progress * 100));
			if (nextPercent === reportedPercent) return;
			reportedPercent = nextPercent;
			setExportState({ ...getExportState(), progress });
			notify();
		},
		onCancel: () => getExportCancelRequested(),
	});

	setExportState({
		isExporting: false,
		progress: getExportState().progress,
		result,
	});
	notify();

	return result;
}

export function cancelProjectExport({
	setExportCancelRequested,
}: {
	setExportCancelRequested: (value: boolean) => void;
}): void {
	setExportCancelRequested(true);
}

export function clearProjectExportState({
	setExportState,
	notify,
}: {
	setExportState: (state: ExportState) => void;
	notify: () => void;
}): void {
	setExportState({ isExporting: false, progress: 0, result: null });
	notify();
}

export function getProjectExportState({
	getExportState,
}: {
	getExportState: () => ExportState;
}): ExportState {
	return getExportState();
}
