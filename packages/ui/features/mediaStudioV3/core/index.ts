import { PlaybackManager } from "./managers/playback-manager";
import { TimelineManager } from "./managers/timeline-manager";
import { ScenesManager } from "./managers/scenes-manager";
import { ProjectManager } from "./managers/project-manager";
import { MediaManager } from "./managers/media-manager";
import { RendererManager } from "./managers/renderer-manager";
import { CommandManager } from "./managers/commands";
import { SaveManager } from "./managers/save-manager";
import { AudioManager } from "./managers/audio-manager";
import { SelectionManager } from "./managers/selection-manager";
import { ClipboardManager } from "./managers/clipboard-manager";
import { DiagnosticsManager } from "./managers/diagnostics-manager";
import { registerDefaultEffects } from "@v3/effects";
import { registerDefaultMasks } from "@v3/masks";
import { registerTranscriptionDiagnostics } from "@v3/transcription/diagnostics";

export class EditorCore {
	private static instance: EditorCore | null = null;
	private _globalVersion = 0;
	public readonly timeline: TimelineManager;
	public readonly command: CommandManager;
	public readonly playback: PlaybackManager;
	public readonly scenes: ScenesManager;
	public readonly project: ProjectManager;
	public readonly media: MediaManager;
	public readonly renderer: RendererManager;
	public readonly save: SaveManager;
	public readonly audio: AudioManager;
	public readonly selection: SelectionManager;
	public readonly clipboard: ClipboardManager;
	public readonly diagnostics: DiagnosticsManager;

	private constructor() {
		registerDefaultEffects();
		registerDefaultMasks();
		this.command = new CommandManager(this);
		this.timeline = new TimelineManager(this);
		this.playback = new PlaybackManager(this);
		this.scenes = new ScenesManager(this);
		this.project = new ProjectManager(this);
		this.media = new MediaManager(this);
		this.renderer = new RendererManager(this);
		this.save = new SaveManager({ editor: this });
		this.audio = new AudioManager(this);
		this.selection = new SelectionManager(this);
		this.clipboard = new ClipboardManager(this);
		this.diagnostics = new DiagnosticsManager(this);
		registerTranscriptionDiagnostics({ diagnostics: this.diagnostics });
		this.playback.bindTimelineScope();
		this.command.registerReactor(() => {
			const activeScene = this.scenes.getActiveSceneOrNull();
			if (!activeScene) {
				return;
			}

			const tracks = activeScene.tracks;
			const prunedTracks = {
				...tracks,
				overlay: tracks.overlay.filter((track) => track.elements.length > 0),
				audio: tracks.audio.filter((track) => track.elements.length > 0),
			};
			if (
				prunedTracks.overlay.length !== tracks.overlay.length ||
				prunedTracks.audio.length !== tracks.audio.length
			) {
				this.timeline.updateTracks(prunedTracks);
			}
		});
		this.save.start();
	}

	static getInstance(): EditorCore {
		if (!EditorCore.instance) {
			EditorCore.instance = new EditorCore();
		}
		return EditorCore.instance;
	}

	static getExistingInstance(): EditorCore | null {
		return EditorCore.instance;
	}

	/**
	 * Dừng mọi side-effect chạy ngầm của các manager (RAF timer playback,
	 * AudioContext + sink mediabunny + scheduler lookahead, vòng lắng nghe save).
	 * Gọi `getInstance()` sau đó sẽ dựng lại instance mới sạch.
	 */
	private teardown(): void {
		// Thứ tự: ngắt save trước (tránh kích lưu giữa lúc dọn) → dừng RAF
		// playback → huỷ export còn chạy → đóng AudioContext/sink và cache media.
		// Export thuộc instance này; để nó sống sau unmount sẽ tiếp tục chiếm WebView
		// dù user đã chuyển sang workspace khác.
		this.save.stop();
		this.playback.destroy();
		this.project.cancelExport();
		this.audio.dispose();
		this.media.clearAllAssets();
	}

	/**
	 * Dọn singleton khi rời Studio (EditorRoot unmount). Gọi teardown rồi null
	 * instance để lần mở Studio sau `getInstance()` tạo bản mới — chống rò
	 * RAF/AudioContext/sink/listener sống ngầm sau khi đóng editor.
	 */
	static destroyInstance(expectedInstance?: EditorCore): void {
		if (!EditorCore.instance) return;
		if (expectedInstance && EditorCore.instance !== expectedInstance) return;

		EditorCore.instance.teardown();
		EditorCore.instance = null;
	}

	static reset(): void {
		EditorCore.destroyInstance();
	}

	/**
	 * Bumped mỗi khi BẤT KỲ manager notify (xem manager.notify pattern).
	 * `useEditor` dùng counter này làm fast-path bail-out — selector chỉ chạy
	 * khi version đổi từ snapshot trước. SEC J1/Option B 28/05.
	 */
	bumpGlobalVersion(): void {
		++this._globalVersion;
	}

	getGlobalVersion(): number {
		return this._globalVersion;
	}
}
