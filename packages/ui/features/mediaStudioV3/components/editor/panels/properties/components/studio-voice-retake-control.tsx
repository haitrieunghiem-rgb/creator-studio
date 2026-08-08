import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
	clearStudioVoiceRetakeFocusRequest,
	getStudioVoiceRetakeFocusRequest,
	getStudioVoiceRetakeProvider,
	subscribeStudioVoiceRetakeProvider,
} from "@v3/agent/studioVoiceRetakeBridge";

function normalized(value: string): string {
	return value.replace(/\s+/g, " ").trim();
}

export function StudioVoiceRetakeControl({ mediaId }: { mediaId: string }) {
	const provider = useSyncExternalStore(
		subscribeStudioVoiceRetakeProvider,
		getStudioVoiceRetakeProvider,
		() => null,
	);
	const focusRequestMediaId = useSyncExternalStore(
		subscribeStudioVoiceRetakeProvider,
		getStudioVoiceRetakeFocusRequest,
		() => null,
	);
	const target = provider?.resolveTarget(mediaId) ?? null;
	const narrationRef = useRef<HTMLTextAreaElement>(null);
	const [narration, setNarration] = useState("");
	const [runningAction, setRunningAction] = useState<"scene" | "all" | null>(null);
	const [feedbackAction, setFeedbackAction] = useState<"scene" | "all">("scene");
	const [status, setStatus] = useState("");
	const [error, setError] = useState("");
	const running = runningAction !== null;

	useEffect(() => {
		setNarration(target?.narration ?? "");
		setFeedbackAction("scene");
		setStatus("");
		setError("");
	}, [target?.sceneId]);

	useEffect(() => {
		if (!running) setNarration(target?.narration ?? "");
	}, [running, target?.narration]);

	useEffect(() => {
		if (!target || focusRequestMediaId !== mediaId) return;
		narrationRef.current?.focus();
		narrationRef.current?.scrollIntoView?.({ block: "nearest" });
		clearStudioVoiceRetakeFocusRequest(mediaId);
	}, [focusRequestMediaId, mediaId, target]);

	if (!provider || !target) return null;
	const edited = normalized(narration) !== normalized(target.narration);
	const needsRetake = target.needsRetake === true;
	const dirty = edited || needsRetake;
	const valid = normalized(narration).length > 0;

	const submit = async () => {
		if (running || !dirty || !valid) return;
		setRunningAction("scene");
		setFeedbackAction("scene");
		setError("");
		setStatus("Đang lưu chỉnh sửa…");
		try {
			const result = await provider.retake({ mediaId, narration }, setStatus);
			const delta = result.newDurationSec - result.oldDurationSec;
			const timing = Math.abs(delta) < 0.05
				? "Thời lượng không đổi đáng kể."
				: `Timeline phía sau đã dời ${Math.abs(delta).toFixed(1)} giây.`;
			setStatus(`Đã thu lại “${result.sceneTitle}”. ${timing}`);
		} catch (reason) {
			setStatus("");
			setError(reason instanceof Error ? reason.message : String(reason));
		} finally {
			setRunningAction(null);
		}
	};

	const replaceAll = async () => {
		if (running || !provider.replaceAllVoices) return;
		setRunningAction("all");
		setFeedbackAction("all");
		setError("");
		setStatus("Đang chuẩn bị thay toàn bộ voice…");
		try {
			const result = await provider.replaceAllVoices(setStatus);
			setStatus(`Đã thay ${result.voiceCount} voice trong bản dựng mới.`);
		} catch (reason) {
			setStatus("");
			setError(reason instanceof Error ? reason.message : String(reason));
		} finally {
			setRunningAction(null);
		}
	};
	const feedback = status
		? <p className="mt-1.5 text-kb-2xs text-muted-foreground" role="status">{status}</p>
		: error
			? <p className="mt-1.5 text-kb-2xs text-destructive" role="alert">{error}</p>
			: null;

	return (
		<div className="mt-3 border-t border-border pt-3" data-studio-voice-retake="">
			<label className="block text-kb-2xs font-medium text-foreground" htmlFor={`voice-retake-${target.sceneId}`}>
				Lời voice · {target.title}
			</label>
			<textarea
				ref={narrationRef}
				id={`voice-retake-${target.sceneId}`}
				value={narration}
				maxLength={20_000}
				disabled={running}
				onChange={(event) => setNarration(event.target.value)}
				className="mt-2 min-h-24 w-full resize-y rounded-md border border-border bg-background px-2.5 py-2 text-kb-xs leading-relaxed text-foreground outline-none focus:border-primary disabled:opacity-60"
			/>
			<button
				type="button"
				disabled={running || !dirty || !valid}
				aria-busy={running}
				onClick={() => void submit()}
				className="studio-pressable mt-2 h-8 w-full rounded-md bg-primary px-3 text-kb-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-45"
			>
				{runningAction === "scene" ? "Đang thu lại…" : needsRetake && !edited ? "Thử lại phần này" : "Thu lại phần này"}
			</button>
			{feedbackAction === "scene" ? feedback : null}
			{provider.replaceAllVoices ? (
				<>
					<button
						type="button"
						data-replace-all-voice=""
						disabled={running}
						aria-busy={runningAction === "all"}
						onClick={() => void replaceAll()}
						className="studio-pressable mt-2 h-8 w-full rounded-md border border-border bg-background px-3 text-kb-xs font-semibold text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
					>
						{runningAction === "all" ? "Đang thay toàn bộ…" : "Thay toàn bộ voice"}
					</button>
					{feedbackAction === "all" ? feedback : null}
					<p className="mt-1.5 text-kb-2xs text-muted-foreground">
						Tạo bản dựng mới. Bản đang mở vẫn được giữ nguyên.
					</p>
				</>
			) : null}
			{needsRetake && !running && !error ? (
				<p className="mt-1.5 text-kb-2xs text-muted-foreground">Lời đã lưu nhưng timeline chưa cập nhật.</p>
			) : !dirty && !running ? (
				<p className="mt-1.5 text-kb-2xs text-muted-foreground">Sửa lời để tạo một voice mới.</p>
			) : null}
		</div>
	);
}
