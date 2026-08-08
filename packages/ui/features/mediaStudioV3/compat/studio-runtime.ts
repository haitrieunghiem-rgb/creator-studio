export type StudioRuntimeCapabilities = {
	legacyAgentWorkflows: boolean;
	polishAgent: boolean;
	fontAgent: boolean;
	voiceAgent: boolean;
	youtubeBgm: boolean;
	internalProjectNavigation: boolean;
	legacyHistoryDrawer: boolean;
	remoteSoundLibrary: boolean;
	automatedVerification: boolean;
	externalMediaCatalog: boolean;
	internalMediaImport: boolean;
	renderedFrameEvidence: boolean;
};

export type StudioMediaImportPolicy = {
	enabled: boolean;
	accept: string;
	multiple: boolean;
	label: string;
	emptyLabel: string;
	emptyMeta: string;
};

const GENERAL_MEDIA_ACCEPT = "image/*,video/*,audio/*,.psd,.fcpxml,.xml,.prproj,application/x-photoshop,image/vnd.adobe.photoshop";
const CREATOR_MEDIA_ACCEPT = "image/*,video/*,audio/*,.psd,application/x-photoshop,image/vnd.adobe.photoshop";

export type StudioRenderedReviewFrame = {
	blob: Blob;
	timestampMs: number;
	width: number;
	height: number;
};

export type StudioRenderedReviewCommand = {
	name: string;
	args?: Record<string, unknown>;
	summary?: string;
	target?: { trackId: string; elementId: string };
};

export type StudioRenderedReviewRequest = {
	goal: string;
	studioProjectId: string;
	studioSceneId: string;
	beforeSnapshotHash: string;
	afterSnapshotHash: string;
	timestampsMs: number[];
	beforeFrames: StudioRenderedReviewFrame[];
	afterFrames: StudioRenderedReviewFrame[];
	context: unknown;
};

export type StudioRenderedReviewResult = {
	success: boolean;
	text?: string;
	error?: string;
	commands?: StudioRenderedReviewCommand[];
};

export type StudioRenderedReviewHost = (
	input: StudioRenderedReviewRequest,
) => Promise<StudioRenderedReviewResult>;

export type StudioWorkflowOpenHost = (workflowId: string) => Promise<void>;

export type StudioRenderedReviewAvailability =
	| { state: "disabled" }
	| { state: "missing-host" }
	| { state: "ready"; host: StudioRenderedReviewHost };

type StudioCapabilityHost = {
	creator?: {
		studio?: {
			capabilities?: Partial<StudioRuntimeCapabilities>;
			openWorkflow?: StudioWorkflowOpenHost;
			isRenderedReviewEnabled?: () => boolean;
			reviewRenderedFrames?: StudioRenderedReviewHost;
		};
	};
};

const STANDALONE_SLASH_COMMANDS = new Set([
	"/undo",
	"/effect",
	"/transition",
	"/intro",
	"/outro",
	"/restart",
]);

export const STANDALONE_STUDIO_PROMPT_MAX_CHARS = 8_000;

/** Thiếu contract thì giữ các capability mặc định của Studio. */
export function getStudioRuntimeCapabilities(): StudioRuntimeCapabilities {
	const studioHost = (globalThis as StudioCapabilityHost).creator?.studio;
	const capabilities = studioHost?.capabilities;
	return {
		legacyAgentWorkflows: capabilities?.legacyAgentWorkflows !== false,
		polishAgent: capabilities?.polishAgent
			?? capabilities?.legacyAgentWorkflows !== false,
		fontAgent: capabilities?.fontAgent
			?? capabilities?.legacyAgentWorkflows !== false,
		voiceAgent: capabilities?.voiceAgent
			?? capabilities?.legacyAgentWorkflows !== false,
		youtubeBgm: capabilities?.youtubeBgm
			?? capabilities?.legacyAgentWorkflows !== false,
		internalProjectNavigation: capabilities?.internalProjectNavigation !== false,
		legacyHistoryDrawer: capabilities?.legacyHistoryDrawer !== false,
		remoteSoundLibrary: capabilities?.remoteSoundLibrary !== false,
		automatedVerification: capabilities?.automatedVerification === true,
		externalMediaCatalog: capabilities?.externalMediaCatalog === true,
		internalMediaImport: capabilities?.internalMediaImport !== false,
		renderedFrameEvidence: capabilities?.renderedFrameEvidence === true,
	};
}

export function getStudioRenderedReviewAvailability(): StudioRenderedReviewAvailability {
	const studio = (globalThis as StudioCapabilityHost).creator?.studio;
	if (studio?.capabilities?.renderedFrameEvidence !== true
		|| studio.isRenderedReviewEnabled?.() === false) return { state: "disabled" };
	if (typeof studio.reviewRenderedFrames !== "function") return { state: "missing-host" };
	return { state: "ready", host: studio.reviewRenderedFrames };
}

export function getStudioRenderedReviewHost(): StudioRenderedReviewHost | null {
	const availability = getStudioRenderedReviewAvailability();
	return availability.state === "ready" ? availability.host : null;
}

export function getStudioWorkflowOpenHost(): StudioWorkflowOpenHost | null {
	const openWorkflow = (globalThis as StudioCapabilityHost).creator?.studio?.openWorkflow;
	return typeof openWorkflow === "function" ? openWorkflow : null;
}

export function parseStandaloneWorkflowCommand(input: string):
	| { kind: "workflow"; workflowId: string }
	| { kind: "invalid-arguments" }
	| null {
	void input;
	return null;
}

export function filterStudioSlashCommands<T extends { cmd: string }>(commands: T[]): T[] {
	const capabilities = getStudioRuntimeCapabilities();
	if (capabilities.legacyAgentWorkflows) return commands;
	return commands.filter((command) => {
		const name = command.cmd.toLowerCase();
		return STANDALONE_SLASH_COMMANDS.has(name)
			|| (name === "/polish" && capabilities.polishAgent)
			|| (name === "/font" && capabilities.fontAgent)
			|| (name === "/voice" && capabilities.voiceAgent)
			|| (name === "/music" && capabilities.youtubeBgm);
	});
}

export function isStudioSlashCommandBlocked(input: string): boolean {
	const capabilities = getStudioRuntimeCapabilities();
	if (capabilities.legacyAgentWorkflows) return false;
	const command = input.trim().split(/\s+/, 1)[0]?.toLowerCase();
	const allowed = command && (STANDALONE_SLASH_COMMANDS.has(command)
		|| (command === "/polish" && capabilities.polishAgent)
		|| (command === "/font" && capabilities.fontAgent)
		|| (command === "/voice" && capabilities.voiceAgent)
		|| (command === "/music" && capabilities.youtubeBgm));
	return Boolean(command?.startsWith("/") && !allowed);
}

export function canImportInternalMedia(): boolean {
	return getStudioRuntimeCapabilities().internalMediaImport;
}

export function getStudioMediaImportPolicy(
	capabilities = getStudioRuntimeCapabilities(),
): StudioMediaImportPolicy {
	const creatorMediaImport = capabilities.externalMediaCatalog && capabilities.internalMediaImport;
	return {
		enabled: capabilities.internalMediaImport,
		accept: creatorMediaImport ? CREATOR_MEDIA_ACCEPT : GENERAL_MEDIA_ACCEPT,
		multiple: true,
		label: creatorMediaImport ? "Import media" : "Import",
		emptyLabel: creatorMediaImport
			? "Thả ảnh, video, âm thanh hoặc bấm để chọn"
			: "Thả file hoặc bấm để chọn",
		emptyMeta: creatorMediaImport ? "Ảnh · video · âm thanh · PSD" : "Video · ảnh · âm thanh",
	};
}

export function getStudioComposerMaxLength(): number | undefined {
	const capabilities = getStudioRuntimeCapabilities();
	return capabilities.automatedVerification && !capabilities.legacyAgentWorkflows
		? STANDALONE_STUDIO_PROMPT_MAX_CHARS
		: undefined;
}

/** Studio đang chạy với host app-local thay vì web app đầy đủ. */
export function isCreatorEmbeddedStudio(): boolean {
	return Boolean((globalThis as { creator?: unknown }).creator);
}

/** API âm thanh OpenCut chỉ có khi chạy web app đầy đủ. */
export function hasStudioSoundsApi(): boolean {
	return !isCreatorEmbeddedStudio();
}
