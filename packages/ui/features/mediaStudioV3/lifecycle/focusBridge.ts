/**
 * Cầu nối focus state của cửa sổ hiện tại tới các manager Studio.
 *
 * Subscriber đăng ký qua `subscribeFocus(fn)` — nhận `true` khi Studio active
 * (foreground), `false` khi background. Các manager nặng (playback RAF, audio
 * scheduler) dùng để tự throttle/pause khi Studio blur.
 *
 * Nguồn dữ liệu là `document.visibilityState`, dùng được trong webview Tauri
 * và trong frontend browser khi phát triển.
 */

export type FocusListener = (isActive: boolean) => void;

let currentActive = true;
const listeners = new Set<FocusListener>();
let bridgeWired = false;

function notifyAll(next: boolean): void {
	if (next === currentActive) return;
	currentActive = next;
	for (const fn of listeners) {
		try {
			fn(next);
		} catch (err) {
			console.warn("[focusBridge] listener error:", err);
		}
	}
}

function wireOnce(): void {
	if (bridgeWired) return;
	bridgeWired = true;

	if (typeof document !== "undefined") {
		const updateFromVisibility = () => {
			notifyAll(document.visibilityState === "visible");
		};
		document.addEventListener("visibilitychange", updateFromVisibility);
		updateFromVisibility();
	}

}

export function isStudioActive(): boolean {
	wireOnce();
	return currentActive;
}

export function subscribeFocus(fn: FocusListener): () => void {
	wireOnce();
	listeners.add(fn);
	return () => {
		listeners.delete(fn);
	};
}
