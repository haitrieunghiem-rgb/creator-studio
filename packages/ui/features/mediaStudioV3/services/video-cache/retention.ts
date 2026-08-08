export class VideoCacheRetention {
	private readonly retained = new Map<string, number>();
	private readonly generations = new Map<string, number>();

	constructor(private readonly maxSinks: number) {}

	retain({ mediaIds, onRelease }: { mediaIds: Iterable<string>; onRelease: () => void }): () => void {
		const uniqueIds = [...new Set(mediaIds)];
		for (const mediaId of uniqueIds) {
			this.retained.set(mediaId, (this.retained.get(mediaId) ?? 0) + 1);
		}
		let released = false;
		return () => {
			if (released) return;
			released = true;
			for (const mediaId of uniqueIds) {
				const count = this.retained.get(mediaId) ?? 0;
				if (count <= 1) this.retained.delete(mediaId);
				else this.retained.set(mediaId, count - 1);
			}
			onRelease();
		};
	}

	selectEvictionCandidate(mediaIds: string[]): string | undefined {
		if (mediaIds.length <= this.maxSinks) return undefined;
		return mediaIds.find((mediaId) => !this.retained.has(mediaId));
	}

	captureGeneration(mediaId: string): number {
		return this.generations.get(mediaId) ?? 0;
	}

	invalidate(mediaId: string): void {
		this.generations.set(mediaId, this.captureGeneration(mediaId) + 1);
	}

	isCurrent(mediaId: string, generation: number): boolean {
		return this.captureGeneration(mediaId) === generation;
	}

	clearRetained(): void {
		this.retained.clear();
	}
}
