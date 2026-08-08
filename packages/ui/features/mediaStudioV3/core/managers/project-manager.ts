import type { EditorCore } from "@v3/core";
import type {
	TProject,
	TProjectMetadata,
	TProjectSortOption,
	TProjectSettings,
	TTimelineViewState,
} from "@v3/project/types";
import type { ExportOptions, ExportResult, ExportState } from "@v3/export";
import {
	cancelProjectExport,
	clearProjectExportState,
	getProjectExportState,
	runProjectExport,
} from "./projectManager/exportOps";
import {
	closeActiveProject,
	deleteProjectsFromStorage,
	duplicateProjectsInStorage,
	renameProjectInStorage,
} from "./projectManager/projectCrud";
import { UpdateProjectSettingsCommand } from "@v3/commands/project";
import { DEFAULTS } from "@v3/timeline/defaults";
import { getRaisedProjectFpsForImportedMedia } from "@v3/fps/utils";
import type { MediaAsset } from "@v3/media/types";
import type { MigrationState } from "./projectManager/types";
export type { MigrationState } from "./projectManager/types";
import { filterAndSortProjects } from "./projectManager/helpers";
import { renderThumbnailFromScene } from "./projectManager/thumbnail";
import {
	createIdleMigrationState,
	runProjectStorageMigrations,
} from "./projectManager/migrate";
import {
	loadAllProjectsMetadata,
	loadProjectFromStorage,
	reinitializeScenesFromActive,
	resolveDefaultProjectId,
} from "./projectManager/load";
import { persistCurrentProject, persistNewProject } from "./projectManager/save";

export class ProjectManager {
	private active: TProject | null = null;
	private savedProjects: TProjectMetadata[] = [];
	private isLoading = true;
	private isInitialized = false;
	private invalidProjectIds = new Set<string>();
	private storageMigrationPromise: Promise<void> | null = null;
	private listeners = new Set<() => void>();
	private migrationState: MigrationState = createIdleMigrationState();
	private exportState: ExportState = {
		isExporting: false,
		progress: 0,
		result: null,
	};
	private exportCancelRequested = false;
	private lastSaveFailedAt = 0;

	constructor(private editor: EditorCore) {}

	private async ensureStorageMigrations(): Promise<void> {
		if (this.storageMigrationPromise) {
			await this.storageMigrationPromise;
			return;
		}

		this.storageMigrationPromise = runProjectStorageMigrations({
			onProgress: (progress) => {
				this.migrationState = progress;
				this.notify();
			},
		});

		await this.storageMigrationPromise;
	}

	async resolveDefaultProject(): Promise<{ id: string; alreadyActive: boolean }> {
		await this.ensureStorageMigrations();

		const resolved = await resolveDefaultProjectId({
			onMetadataLoaded: (metadata) => {
				this.savedProjects = metadata;
				this.isInitialized = true;
				this.notify();
			},
		});

		if (resolved !== "create-new") {
			return resolved;
		}

		const id = await this.createNewProject({ name: "Dự án chưa đặt tên" });
		return { id, alreadyActive: true };
	}

	async createNewProject({ name }: { name: string }): Promise<string> {
		return persistNewProject({
			editor: this.editor,
			name,
			setActive: (project) => {
				this.active = project;
			},
			notify: () => this.notify(),
			updateMetadata: (project) => this.updateMetadata(project),
		});
	}

	async loadProject({ id }: { id: string }): Promise<void> {
		if (!this.isInitialized) {
			this.isLoading = true;
			this.notify();
		}

		this.editor.save.pause();
		await this.ensureStorageMigrations();

		try {
			await loadProjectFromStorage({
				editor: this.editor,
				id,
				setActive: (project) => {
					this.active = project;
				},
				notify: () => this.notify(),
				updateThumbnailFromTimeline: () => this.updateThumbnailFromTimeline(),
				saveCurrentProject: () => this.saveCurrentProject(),
			});
		} catch (error) {
			console.error("Failed to load project:", error);
			if (this.active) {
				reinitializeScenesFromActive({
					editor: this.editor,
					active: this.active,
				});
			}
			throw error;
		} finally {
			this.isLoading = false;
			this.notify();
			this.editor.save.resume();
		}
	}

	async saveCurrentProject(): Promise<void> {
		if (!this.active) return;

		this.active = await persistCurrentProject({
			editor: this.editor,
			active: this.active,
			updateMetadata: (project) => this.updateMetadata(project),
			lastSaveFailedAt: this.lastSaveFailedAt,
			setLastSaveFailedAt: (value) => {
				this.lastSaveFailedAt = value;
			},
		});
	}

	async export({ options }: { options: ExportOptions }): Promise<ExportResult> {
		return runProjectExport({
			editor: this.editor,
			options,
			getExportCancelRequested: () => this.exportCancelRequested,
			setExportCancelRequested: (value) => {
				this.exportCancelRequested = value;
			},
			setExportState: (state) => {
				this.exportState = state;
			},
			getExportState: () => this.exportState,
			notify: () => this.notify(),
		});
	}

	cancelExport(): void {
		cancelProjectExport({
			setExportCancelRequested: (value) => {
				this.exportCancelRequested = value;
			},
		});
	}

	clearExportState(): void {
		clearProjectExportState({
			setExportState: (state) => {
				this.exportState = state;
			},
			notify: () => this.notify(),
		});
	}

	getExportState(): ExportState {
		return getProjectExportState({
			getExportState: () => this.exportState,
		});
	}

	async loadAllProjects(): Promise<void> {
		if (!this.isInitialized) {
			this.isLoading = true;
			this.notify();
		}

		try {
			await this.ensureStorageMigrations();
			await loadAllProjectsMetadata({
				onLoaded: (metadata) => {
					this.savedProjects = metadata;
					this.notify();
				},
				onError: (error) => {
					console.error("Failed to load projects:", error);
				},
			});
		} catch (error) {
			console.error("Failed to run migrations:", error);
		} finally {
			this.isLoading = false;
			this.isInitialized = true;
			this.notify();
		}
	}

	async deleteProjects({ ids }: { ids: string[] }): Promise<void> {
		await deleteProjectsFromStorage({
			ids,
			getActive: () => this.active,
			setActive: (project) => {
				this.active = project;
			},
			setSavedProjects: (projects) => {
				this.savedProjects = projects;
			},
			getSavedProjects: () => this.savedProjects,
			editor: this.editor,
			notify: () => this.notify(),
		});
	}

	closeProject(): void {
		closeActiveProject({
			setActive: (project) => {
				this.active = project;
			},
			editor: this.editor,
			notify: () => this.notify(),
		});
	}

	async renameProject({
		id,
		name,
	}: {
		id: string;
		name: string;
	}): Promise<void> {
		await renameProjectInStorage({
			id,
			name,
			getActive: () => this.active,
			setActive: (project) => {
				this.active = project;
			},
			updateMetadata: (project) => this.updateMetadata(project),
			notify: () => this.notify(),
		});
	}

	async duplicateProjects({ ids }: { ids: string[] }): Promise<string[]> {
		return duplicateProjectsInStorage({
			ids,
			getSavedProjects: () => this.savedProjects,
			updateMetadata: (project) => this.updateMetadata(project),
		});
	}

	async updateSettings({
		settings,
		pushHistory = true,
	}: {
		settings: Partial<TProjectSettings>;
		pushHistory?: boolean;
	}): Promise<void> {
		if (!this.active) return;

		const command = new UpdateProjectSettingsCommand(settings);
		if (pushHistory) {
			this.editor.command.execute({ command });
			return;
		}

		command.execute();
	}

	ratchetFpsForImportedMedia({
		importedAssets,
	}: {
		importedAssets: Array<Pick<MediaAsset, "type" | "fps">>;
	}): import("opencut-wasm").FrameRate | null {
		if (!this.active) return null;

		const nextFps = getRaisedProjectFpsForImportedMedia({
			currentFps: this.active.settings.fps,
			importedAssets,
		});
		if (nextFps === null) return null;

		new UpdateProjectSettingsCommand({ fps: nextFps }).execute();
		return nextFps;
	}

	async updateThumbnail({ thumbnail }: { thumbnail: string }): Promise<void> {
		if (!this.active) return;

		const updatedProject: TProject = {
			...this.active,
			metadata: { ...this.active.metadata, thumbnail, updatedAt: new Date() },
		};
		this.active = updatedProject;
		this.notify();
		this.updateMetadata(updatedProject);
		this.editor.save.markDirty();
	}

	async prepareExit(): Promise<void> {
		if (!this.active) return;

		try {
			const didUpdateThumbnail = await this.updateThumbnailFromTimeline();
			if (didUpdateThumbnail) {
				await this.editor.save.flush();
			}
		} catch (error) {
			console.error("Failed to generate project thumbnail on exit:", error);
		}
	}

	getFilteredAndSortedProjects({
		searchQuery,
		sortOption,
	}: {
		searchQuery: string;
		sortOption: TProjectSortOption;
	}): TProjectMetadata[] {
		return filterAndSortProjects({
			projects: this.savedProjects,
			searchQuery,
			sortOption,
		});
	}

	isInvalidProjectId({ id }: { id: string }): boolean {
		return this.invalidProjectIds.has(id);
	}

	markProjectIdAsInvalid({ id }: { id: string }): void {
		this.invalidProjectIds.add(id);
		this.notify();
	}

	clearInvalidProjectIds(): void {
		this.invalidProjectIds.clear();
		this.notify();
	}

	getActive(): TProject {
		if (!this.active) {
			throw new Error("No active project");
		}
		return this.active;
	}

	getActiveOrNull(): TProject | null {
		return this.active;
	}

	getTimelineViewState(): TTimelineViewState {
		return this.active?.timelineViewState ?? DEFAULTS.timeline.viewState;
	}

	setTimelineViewState({ viewState }: { viewState: TTimelineViewState }): void {
		if (!this.active) return;
		this.active = {
			...this.active,
			timelineViewState: viewState ?? undefined,
		};
		this.editor.save.markDirty();
		this.notify();
	}

	getSavedProjects(): TProjectMetadata[] {
		return this.savedProjects;
	}

	getIsLoading(): boolean {
		return this.isLoading;
	}

	getIsInitialized(): boolean {
		return this.isInitialized;
	}

	getMigrationState(): MigrationState {
		return this.migrationState;
	}

	setActiveProject({ project }: { project: TProject }): void {
		this.active = project;
		this.notify();
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	private async updateThumbnailFromTimeline(): Promise<boolean> {
		if (!this.active) return false;

		const activeScene = this.editor.scenes.getActiveSceneOrNull();
		if (!activeScene) return false;

		const thumbnailDataUrl = await renderThumbnailFromScene({
			project: this.active,
			activeScene,
			mediaAssets: this.editor.media.getAssets(),
			duration: this.editor.timeline.getTotalDuration(),
		});

		await this.updateThumbnail({ thumbnail: thumbnailDataUrl });
		return true;
	}

	private updateMetadata(project: TProject): void {
		const index = this.savedProjects.findIndex(
			(p) => p.id === project.metadata.id,
		);

		if (index !== -1) {
			this.savedProjects = this.savedProjects.with(index, project.metadata);
		} else {
			this.savedProjects = [project.metadata, ...this.savedProjects];
		}

		this.notify();
	}

	private notify(): void {
		this.editor.bumpGlobalVersion();
		this.listeners.forEach((fn) => {
			fn();
		});
	}
}
