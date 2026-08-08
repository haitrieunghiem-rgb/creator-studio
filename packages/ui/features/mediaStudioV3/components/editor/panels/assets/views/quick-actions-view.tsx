/**
 * Mẫu nhanh — recipe AI có backend nhưng chưa có tab riêng (Ken Burns, ticker chạy, batch mute).
 */
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileText, Sparkles, Volume2, VolumeX } from "@ui/icons/lucide";
import { PanelView } from "@v3/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@v3/editor/use-editor";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import { executeAiCommand, getPlayheadMediaTime, secondsToMediaTime } from "@v3/ai";
import { EditorCore } from "@v3/core";
import { mediaTimeToSeconds } from "@v3/wasm";
import { canElementHaveAudio, canTrackHaveAudio } from "@v3/timeline";
import { toast } from "sonner";

function getElementMediaRange(trackId: string, elementId: string): { startTime: unknown; endTime: unknown } | null {
	const scene = EditorCore.getInstance().scenes.getActiveSceneOrNull();
	if (!scene) return null;
	const tracks = [
		scene.tracks.main,
		...(scene.tracks.overlay ?? []),
		...(scene.tracks.audio ?? []),
	];
	for (const t of tracks) {
		if (t.id !== trackId) continue;
		const el = (t.elements ?? []).find((e: { id: string }) => e.id === elementId);
		if (!el?.startTime || !el?.duration) return null;
		const startSec = mediaTimeToSeconds({ time: el.startTime as never });
		const durSec = mediaTimeToSeconds({ time: el.duration as never });
		return {
			startTime: el.startTime,
			endTime: secondsToMediaTime(startSec + Math.max(0.1, durSec)),
		};
	}
	return null;
}

export function QuickActionsView() {
	const { t } = useTranslation();
	const editor = useEditor();
	const { selectedElements } = useElementSelection();
	const [tickerText, setTickerText] = useState(() =>
		t("studio.quickActions.defaultTicker"),
	);
	const [busy, setBusy] = useState<string | null>(null);

	const applyKenBurns = useCallback(() => {
		if (selectedElements.length !== 1) {
			toast.error(t("studio.quickActions.selectOneClip"));
			return;
		}
		const ref = selectedElements[0];
		const range = getElementMediaRange(ref.trackId, ref.elementId);
		if (!range) {
			toast.error(t("studio.quickActions.readDurationFailed"));
			return;
		}
		setBusy("kenburns");
		const r = executeAiCommand({
			name: "studio.kenBurnsZoom",
			args: {
				element: ref,
				scaleFrom: 1,
				scaleTo: 1.12,
				startTime: range.startTime,
				endTime: range.endTime,
			},
		});
		setBusy(null);
		if (r.ok) toast.success(t("studio.quickActions.kenBurnsSuccess"));
		else toast.error(r.error || t("studio.quickActions.kenBurnsFailed"));
	}, [selectedElements, t]);

	const applyNewsTicker = useCallback(() => {
		const totalDuration = editor.timeline.getTotalDuration();
		if (Number(totalDuration) <= 0) {
			toast.error(t("studio.quickActions.noScene"));
			return;
		}
		const startSec = mediaTimeToSeconds({ time: getPlayheadMediaTime() as never });
		const totalSec = mediaTimeToSeconds({ time: totalDuration });
		const durationSec = Math.max(4, totalSec - startSec);
		setBusy("ticker");
		const r = executeAiCommand({
			name: "studio.text.newsTicker",
			args: {
				text: tickerText.trim() || t("studio.quickActions.fallbackTicker"),
				startSec,
				durationSec,
				scrollSec: 8,
			},
		});
		setBusy(null);
		if (r.ok) toast.success(t("studio.quickActions.tickerSuccess"));
		else toast.error(r.error || t("studio.quickActions.tickerFailed"));
	}, [editor, t, tickerText]);

	const getSelectedAudioClip = useCallback(() => {
		if (selectedElements.length !== 1) return null;
		const ref = selectedElements[0];
		const scene = EditorCore.getInstance().scenes.getActiveSceneOrNull();
		if (!scene) return null;
		const tracks = [
			scene.tracks.main,
			...(scene.tracks.overlay ?? []),
			...(scene.tracks.audio ?? []),
		];
		for (const t of tracks) {
			if (t.id !== ref.trackId) continue;
			const el = (t.elements ?? []).find((e: { id: string }) => e.id === ref.elementId);
			if (el && canElementHaveAudio(el)) {
				return { ref, duration: el.duration };
			}
		}
		return null;
	}, [selectedElements]);

	const applyVolumeFadeIn = useCallback(() => {
		const clip = getSelectedAudioClip();
		if (!clip) {
			toast.error(t("studio.quickActions.selectAudioClip"));
			return;
		}
		setBusy("vfade-in");
		const r = executeAiCommand({
			name: "studio.audio.volumeFadeIn",
			args: { element: clip.ref, durationSec: 1.5 },
		});
		setBusy(null);
		if (r.ok) toast.success(t("studio.quickActions.fadeInSuccess"));
		else toast.error(r.error || t("studio.quickActions.fadeInFailed"));
	}, [getSelectedAudioClip, t]);

	const applyVolumeFadeOut = useCallback(() => {
		const clip = getSelectedAudioClip();
		if (!clip?.duration) {
			toast.error(t("studio.quickActions.selectAudioClip"));
			return;
		}
		const durSec = mediaTimeToSeconds({ time: clip.duration as never });
		setBusy("vfade-out");
		const r = executeAiCommand({
			name: "studio.audio.volumeFadeOut",
				args: {
					element: clip.ref,
					durationSec: Math.min(1.5, Math.max(0.2, durSec)),
					endTime: clip.duration,
				},
			});
		setBusy(null);
		if (r.ok) toast.success(t("studio.quickActions.fadeOutSuccess"));
		else toast.error(r.error || t("studio.quickActions.fadeOutFailed"));
	}, [getSelectedAudioClip, t]);

	const muteAllAudioTracks = useCallback(() => {
		const scene = editor.scenes.getActiveSceneOrNull();
		if (!scene) return;
		const ids = [
			scene.tracks.main,
			...(scene.tracks.overlay ?? []),
			...(scene.tracks.audio ?? []),
		]
			.filter((t) => canTrackHaveAudio(t))
			.map((t) => t.id);
		if (ids.length === 0) {
			toast.error(t("studio.quickActions.noAudioTracks"));
			return;
		}
		setBusy("mute");
		const r = executeAiCommand({ name: "studio.muteTracks", args: { trackIds: ids } });
		setBusy(null);
		if (r.ok) {
			toast.success(t("studio.quickActions.muteSuccess", { count: ids.length }));
		} else {
			toast.error(r.error || t("studio.quickActions.muteFailed"));
		}
	}, [editor, t]);

	return (
		<PanelView hideHeader>
			<section className="space-y-1.5">
				<h3 className="text-kb-2xs font-medium text-muted-foreground">
					{t("studio.quickActions.video")}
				</h3>
				<button
					type="button"
					disabled={!!busy}
					onClick={applyKenBurns}
					className="flex h-8 w-full items-center gap-1.5 rounded-md border border-border px-2 text-left text-kb-xs hover:bg-secondary disabled:opacity-50"
				>
					<Sparkles className="size-4 shrink-0 text-sky-400" />
					{t("studio.quickActions.kenBurns")}
				</button>
			</section>

			<section className="mt-2 space-y-1.5 border-t border-border pt-2">
				<h3 className="text-kb-2xs font-medium text-muted-foreground">
					{t("studio.quickActions.ticker")}
				</h3>
				<input
					value={tickerText}
					onChange={(e) => setTickerText(e.target.value)}
					className="h-7 w-full rounded-md border border-border bg-background px-2 text-kb-xs"
					placeholder={t("studio.quickActions.tickerPlaceholder")}
				/>
				<button
					type="button"
					disabled={!!busy}
					onClick={applyNewsTicker}
					className="flex h-8 w-full items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2 text-kb-xs font-medium hover:bg-primary/20 disabled:opacity-50"
				>
					<FileText className="size-4 shrink-0 text-violet-400" />
					{t("studio.quickActions.addTicker")}
				</button>
			</section>

			<section className="mt-2 space-y-1.5 border-t border-border pt-2">
				<h3 className="text-kb-2xs font-medium text-muted-foreground">
					{t("studio.quickActions.audio")}
				</h3>
				<div className="grid grid-cols-2 gap-1.5">
					<button
						type="button"
						disabled={!!busy}
						onClick={applyVolumeFadeIn}
						className="flex h-8 items-center gap-1.5 rounded-md border border-border px-2 text-kb-xs hover:bg-secondary disabled:opacity-50"
					>
						<Volume2 className="size-4 shrink-0 text-emerald-400" />
						{t("studio.quickActions.fadeIn")}
					</button>
					<button
						type="button"
						disabled={!!busy}
						onClick={applyVolumeFadeOut}
						className="flex h-8 items-center gap-1.5 rounded-md border border-border px-2 text-kb-xs hover:bg-secondary disabled:opacity-50"
					>
						<Volume2 className="size-4 shrink-0 text-amber-400" />
						{t("studio.quickActions.fadeOut")}
					</button>
				</div>
				<button
					type="button"
					disabled={!!busy}
					onClick={muteAllAudioTracks}
					className="flex h-8 w-full items-center gap-1.5 rounded-md border border-border px-2 text-left text-kb-xs hover:bg-secondary disabled:opacity-50"
				>
					<VolumeX className="size-4 shrink-0 text-rose-400" />
					{t("studio.quickActions.toggleMute")}
				</button>
			</section>
		</PanelView>
	);
}
