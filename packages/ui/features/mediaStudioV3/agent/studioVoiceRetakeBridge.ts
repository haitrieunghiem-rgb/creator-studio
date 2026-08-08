export interface StudioVoiceRetakeTarget {
	mediaId: string;
	sceneId: string;
	title: string;
	narration: string;
	needsRetake?: boolean;
}

export interface StudioVoiceRetakeRequest {
	mediaId: string;
	narration: string;
}

export interface StudioVoiceRetakeResult {
	revisionId: string;
	sceneTitle: string;
	oldDurationSec: number;
	newDurationSec: number;
}

export interface StudioVoiceReplaceAllResult {
	revisionId: string;
	voiceCount: number;
}

export interface StudioVoiceRetakeProvider {
	resolveTarget: (mediaId: string) => StudioVoiceRetakeTarget | null;
	openEditor: (mediaId: string) => void;
	retake: (
		request: StudioVoiceRetakeRequest,
		onStatus: (status: string) => void,
	) => Promise<StudioVoiceRetakeResult>;
	replaceAllVoices?: (
		onStatus: (status: string) => void,
	) => Promise<StudioVoiceReplaceAllResult>;
}

let activeProvider: StudioVoiceRetakeProvider | null = null;
let focusRequestMediaId: string | null = null;
const listeners = new Set<() => void>();

function notify(): void {
	for (const listener of listeners) listener();
}

export function setStudioVoiceRetakeProvider(
	provider: StudioVoiceRetakeProvider | null,
): () => void {
	activeProvider = provider;
	focusRequestMediaId = null;
	notify();
	return () => {
		if (activeProvider !== provider) return;
		activeProvider = null;
		focusRequestMediaId = null;
		notify();
	};
}

export function getStudioVoiceRetakeProvider(): StudioVoiceRetakeProvider | null {
	return activeProvider;
}

export function subscribeStudioVoiceRetakeProvider(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function requestStudioVoiceRetakeFocus(mediaId: string): void {
	focusRequestMediaId = mediaId;
	notify();
}

export function getStudioVoiceRetakeFocusRequest(): string | null {
	return focusRequestMediaId;
}

export function clearStudioVoiceRetakeFocusRequest(mediaId: string): void {
	if (focusRequestMediaId !== mediaId) return;
	focusRequestMediaId = null;
	notify();
}
