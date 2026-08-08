import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import { EditorCore } from "@v3/core";

const SNAPSHOT_UNSET = Symbol("snapshotUnset");

function isShallowEqual({
	a,
	b,
}: {
	a: unknown;
	b: unknown;
}): boolean {
	if (Object.is(a, b)) return true;
	if (!Array.isArray(a) || !Array.isArray(b)) return false;
	if (a.length !== b.length) return false;
	return a.every((item, i) => Object.is(item, b[i]));
}

const subscribeNone = () => () => {};

// ⚠️ subscribeAll subscribe CẢ 9 domain manager cho mọi consumer — CỐ Ý.
// Cross-coupled dày đặc (Timeline↔Scenes 6 chỗ, Project↔Scenes 9, Renderer 5
// domain) → per-domain BLOCKED (đổi scene → getTotalDuration stale).
//
// 28/05 J1/Option B: thêm fast-path bằng `editor.getGlobalVersion()` (bump
// trong mọi notify()). Nếu version chưa đổi từ snapshot trước → trả cache cũ
// ngay, KHÔNG chạy selector. Giảm CPU khi 60fps notify (playback) × 145
// consumer. Sau version check vẫn deep equal sau selector — chặn re-render khi
// data thay đổi nhưng selector trả ref ổn định.
export function useEditor(): EditorCore;
export function useEditor<T>(selector: (editor: EditorCore) => T): T;
export function useEditor<T>(
	selector?: (editor: EditorCore) => T,
): EditorCore | T {
	const editor = useMemo(() => EditorCore.getInstance(), []);
	const snapshotCacheRef = useRef<T | typeof SNAPSHOT_UNSET>(SNAPSHOT_UNSET);
	const lastVersionRef = useRef<number>(-1);

	const subscribeAll = useCallback(
		(onChange: () => void) => {
			const unsubscribers = [
				editor.playback.subscribe(onChange),
				editor.timeline.subscribe(onChange),
				editor.scenes.subscribe(onChange),
				editor.project.subscribe(onChange),
				editor.media.subscribe(onChange),
				editor.renderer.subscribe(onChange),
				editor.selection.subscribe(onChange),
				editor.clipboard.subscribe(onChange),
				editor.diagnostics.subscribe(onChange),
			];
			return () => {
				unsubscribers.forEach((unsubscribe) => {
					unsubscribe();
				});
			};
		},
		[editor],
	);

	const getSnapshot = useCallback((): EditorCore | T => {
		if (!selector) {
			return editor;
		}

		// Fast-path: nếu globalVersion chưa đổi từ snapshot trước → cache hợp lệ
		// chắc chắn, KHÔNG cần chạy selector. Tiết kiệm CPU khi 60fps notify
		// (playback) × 145 consumer.
		const currentVersion = editor.getGlobalVersion();
		if (
			snapshotCacheRef.current !== SNAPSHOT_UNSET &&
			lastVersionRef.current === currentVersion
		) {
			return snapshotCacheRef.current as T;
		}

		const next = selector(editor);
		if (
			snapshotCacheRef.current !== SNAPSHOT_UNSET &&
			isShallowEqual({
				a: snapshotCacheRef.current,
				b: next,
			})
		) {
			lastVersionRef.current = currentVersion;
			return snapshotCacheRef.current;
		}

		snapshotCacheRef.current = next;
		lastVersionRef.current = currentVersion;
		return next;
	}, [editor, selector]);

	return useSyncExternalStore(
		selector ? subscribeAll : subscribeNone,
		getSnapshot,
		getSnapshot,
	);
}
