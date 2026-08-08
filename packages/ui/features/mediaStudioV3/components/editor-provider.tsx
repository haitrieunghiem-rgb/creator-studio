
import { useEffect, useState } from "react";
import { useRouter } from "@v3/compat/next-navigation";
import { Loader2 } from "@ui/icons/lucide";
import { EditorCore } from "@v3/core";
import { useEditor } from "@v3/editor/use-editor";
import { useKeybindingsListener } from "@v3/actions/use-keybindings";
import { useKeybindingsStore } from "@v3/actions/keybindings-store";
import { useTimelineStore } from "@v3/timeline/timeline-store";
import { useEditorActions } from "@v3/actions/use-editor-actions";
import { loadFontAtlas, loadStudioDefaultFonts } from "@v3/fonts/google-fonts";
import { isStudioDefaultProjectSentinel } from "@v3/project/default-project-id";
import { toast } from "sonner";
import {
	initializeGpuRenderer,
	isGpuAvailable,
} from "@v3/services/renderer/gpu-renderer";

interface EditorProviderProps {
	projectId: string;
	allowCreateFallback?: boolean;
	children: React.ReactNode;
}

export function EditorProvider({
	projectId: initialProjectId,
	allowCreateFallback = true,
	children,
}: EditorProviderProps) {
	const editor = useEditor();
	const activeProject = useEditor((e) => e.project.getActiveOrNull());
	const activeScene = useEditor((e) => e.scenes.getActiveSceneOrNull());
	const router = useRouter();
	const [projectId, setProjectId] = useState(initialProjectId);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const { setLoadingProject } = useKeybindingsStore();

	useEffect(() => {
		setLoadingProject(isLoading);
	}, [isLoading, setLoadingProject]);

	useEffect(() => {
		let cancelled = false;
		const editor = EditorCore.getInstance();

		const loadProject = async () => {
			const log = (step: string, extra?: unknown) =>
				console.log(`[StudioV3] ${step}`, extra ?? '');
			try {
				setIsLoading(true);
				log('STEP 1/4 initializeGpuRenderer start');
				const gpuInitialization = initializeGpuRenderer();
				let gpuTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
				const gpuTimeout = new Promise<void>((resolve) => {
					gpuTimeoutHandle = setTimeout(() => {
						log('STEP 1/4 GPU init timed out after 5s, continuing without GPU');
						resolve();
					}, 5000);
				});
				await Promise.race([gpuInitialization, gpuTimeout]);
				if (gpuTimeoutHandle) clearTimeout(gpuTimeoutHandle);
				log('STEP 1/4 initializeGpuRenderer done, gpu=', isGpuAvailable());
				editor.renderer.setDegraded(!isGpuAvailable());
				if (!isGpuAvailable()) {
					void gpuInitialization.then(() => {
						if (!cancelled) editor.renderer.setDegraded(!isGpuAvailable());
					});
				}

				let targetId = initialProjectId;
				let skipLoad = false;

				if (isStudioDefaultProjectSentinel(initialProjectId)) {
					log('STEP 2/4 resolveDefaultProject');
					const resolved = await editor.project.resolveDefaultProject();
					targetId = resolved.id;
					skipLoad = resolved.alreadyActive;
					log('STEP 2/4 resolveDefaultProject done', {
						id: targetId,
						skipLoad,
					});
				} else {
					log('STEP 2/4 loadProject', targetId);
				}

				if (!skipLoad) {
					await editor.project.loadProject({ id: targetId });
					log('STEP 2/4 loadProject done');
				}

				if (cancelled) return;

				if (targetId !== initialProjectId) {
					setProjectId(targetId);
				}

				void editor.project.loadAllProjects().catch((err) => {
					// IndexedDB quota / corruption → project list biến mất. Bao giờ cũng
					// log + báo toast để user biết, không silent nuốt.
					console.error('[StudioV3] loadAllProjects failed:', err);
					toast.error('Không tải được danh sách project — kiểm tra dung lượng trình duyệt hoặc thử khởi động lại.');
				});

				log('STEP 4/4 setIsLoading(false)');
				setIsLoading(false);
				void loadStudioDefaultFonts();
				loadFontAtlas();
			} catch (err) {
				// Catch-all này từng NUỐT lỗi → tạo project rỗng "Dự án chưa đặt tên"
				// (timeline trống) mà không ai biết vì sao. Log rõ name+message để lần
				// sau lỗi load (vd font NetworkError) hiện ngay, không bị che.
				console.warn(
					'[StudioV3] loadProject threw:',
					(err as { name?: string })?.name,
					'|',
					(err as { message?: string })?.message,
					err,
				);
				if (cancelled) return;

				const wasmPanicOnLoad = (window as Window & { __wasmPanic?: string })
					.__wasmPanic;
				if (wasmPanicOnLoad) {
					delete (window as Window & { __wasmPanic?: string }).__wasmPanic;
					setError(wasmPanicOnLoad);
					setIsLoading(false);
					return;
				}

				if (!allowCreateFallback) {
					setError(
						err instanceof Error ? err.message : "Không tải được project",
					);
					setIsLoading(false);
					return;
				}

				// Trên fresh install, project ID mặc định chưa tồn tại. Khi được phép,
				// fall back tạo project mới để người dùng vào được timeline.
				try {
					console.log('[StudioV3] STEP 3/4 createNewProject');
					const newProjectId = await editor.project.createNewProject({
						name: "Dự án chưa đặt tên",
					});
					console.log('[StudioV3] STEP 3/4 createNewProject done, id=', newProjectId);
					if (cancelled) return;
					if (newProjectId !== initialProjectId) {
						setProjectId(newProjectId);
					}
					console.log('[StudioV3] STEP 4/4 setIsLoading(false) [via create path]');
					setIsLoading(false);
					void loadStudioDefaultFonts();
					loadFontAtlas();
				} catch (createErr) {
					console.error('[StudioV3] createNewProject failed:', createErr);
					const wasmPanic = (window as Window & { __wasmPanic?: string })
						.__wasmPanic;
					if (wasmPanic) {
						delete (window as Window & { __wasmPanic?: string }).__wasmPanic;
						setError(wasmPanic);
					} else {
						setError(
							createErr instanceof Error
								? createErr.message
								: "Failed to create project",
						);
					}
					setIsLoading(false);
				}
			}
		};

		loadProject();

		return () => {
			cancelled = true;
		};
		// router intentionally not in deps — singleton, navigation is side-effect only
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [initialProjectId, allowCreateFallback]);

	// Project có thể load xong khi scenes[] rỗng — ensureMainScene tạo Main scene.
	useEffect(() => {
		if (isLoading || !activeProject || activeScene) return;
		editor.scenes.initializeScenes({
			scenes: activeProject.scenes ?? [],
			currentSceneId: activeProject.currentSceneId,
		});
	}, [isLoading, activeProject, activeScene, editor]);

	if (error) {
		return (
			<div className="flex h-full min-h-0 w-full items-center justify-center bg-[#000000]">
				<div className="flex flex-col items-center gap-4 px-4 text-center">
					<p className="text-destructive text-kb-md">{error}</p>
				</div>
			</div>
		);
	}

	if (isLoading) {
		return (
			<div className="flex h-full min-h-0 w-full items-center justify-center bg-[#000000]">
				<div className="flex flex-col items-center gap-4">
					<Loader2 className="text-muted-foreground kg-loading" size={24} />
					<p className="text-muted-foreground text-kb-md">Loading project...</p>
				</div>
			</div>
		);
	}

	if (!activeProject) {
		return (
			<>
				<RecoverMissingProject
					projectId={projectId}
					allowCreateFallback={allowCreateFallback}
					onProjectIdChange={setProjectId}
					onLoadingChange={setIsLoading}
					onError={setError}
				/>
				<div className="flex h-full min-h-0 w-full items-center justify-center bg-[#000000]">
					<div className="flex flex-col items-center gap-4">
						<Loader2 className="text-muted-foreground kg-loading" size={24} />
						<p className="text-muted-foreground text-kb-md">Đang mở project...</p>
					</div>
				</div>
			</>
		);
	}

	if (!activeScene) {
		return (
			<div className="flex h-full min-h-0 w-full items-center justify-center bg-[#000000]">
				<div className="flex flex-col items-center gap-4">
					<Loader2 className="text-muted-foreground kg-loading" size={24} />
					<p className="text-muted-foreground text-kb-md">Preparing timeline...</p>
				</div>
			</div>
		);
	}

	return (
		<>
			<EditorRuntimeBindings />
			{children}
		</>
	);
}

/** Sau Exit project hoặc khi singleton mất active, tạo hoặc tải lại project. */
function RecoverMissingProject({
	projectId,
	allowCreateFallback,
	onProjectIdChange,
	onLoadingChange,
	onError,
}: {
	projectId: string;
	allowCreateFallback: boolean;
	onProjectIdChange: (id: string) => void;
	onLoadingChange: (loading: boolean) => void;
	onError: (message: string | null) => void;
}) {
	useEffect(() => {
		let cancelled = false;
		const editor = EditorCore.getInstance();

		const recover = async () => {
			onError(null);
			try {
				if (editor.project.getActiveOrNull()) return;

				const tryId = isStudioDefaultProjectSentinel(projectId)
					? null
					: projectId;

				if (tryId) {
					try {
						await editor.project.loadProject({ id: tryId });
						return;
					} catch (loadError) {
						if (!allowCreateFallback) throw loadError;
						/* fall through to create */
					}
				}

				if (!allowCreateFallback) {
					throw new Error(`Project with id ${projectId} not found`);
				}

				const newId = await editor.project.createNewProject({
					name: "Dự án chưa đặt tên",
				});
				if (cancelled) return;
				onProjectIdChange(newId);
			} catch (err) {
				if (!cancelled) {
					onError(
						err instanceof Error ? err.message : "Failed to open project",
					);
				}
			} finally {
				if (!cancelled) {
					onLoadingChange(false);
					void loadStudioDefaultFonts();
					loadFontAtlas();
				}
			}
		};

		void recover();
		return () => {
			cancelled = true;
		};
	}, [
		projectId,
		allowCreateFallback,
		onProjectIdChange,
		onLoadingChange,
		onError,
	]);

	return null;
}

function EditorRuntimeBindings() {
	const editor = useEditor();
	const rippleEditingEnabled = useTimelineStore(
		(state) => state.rippleEditingEnabled,
	);

	useEffect(() => {
		editor.command.isRippleEnabled = rippleEditingEnabled;
	}, [editor, rippleEditingEnabled]);

	useEffect(() => {
		const handleBeforeUnload = (event: BeforeUnloadEvent) => {
			if (!editor.save.getIsDirty()) return;
			event.preventDefault();
			(event as unknown as { returnValue: string }).returnValue = "";
		};

		window.addEventListener("beforeunload", handleBeforeUnload);
		return () => window.removeEventListener("beforeunload", handleBeforeUnload);
	}, [editor]);

	useEditorActions();
	useKeybindingsListener();
	return null;
}
