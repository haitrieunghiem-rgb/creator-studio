import { captureVideoThumbnailFromUrl } from '@v3/media/thumbnail';

export class TimelineThumbnailCache {
  private readonly thumbnails = new Map<string, Promise<string>>();

  constructor(private readonly maxEntries = 64) {}

  get({ sourceKey, url }: { sourceKey: string; url: string }): Promise<string> {
    const existing = this.thumbnails.get(sourceKey);
    if (existing) {
      this.thumbnails.delete(sourceKey);
      this.thumbnails.set(sourceKey, existing);
      return existing;
    }

    const thumbnail = captureVideoThumbnailFromUrl({ url }).catch((error) => {
      this.thumbnails.delete(sourceKey);
      throw error;
    });
    this.thumbnails.set(sourceKey, thumbnail);
	while (this.thumbnails.size > this.maxEntries) {
		const oldestKey = this.thumbnails.keys().next().value as string | undefined;
		if (!oldestKey) break;
		this.thumbnails.delete(oldestKey);
	}
    return thumbnail;
  }
}

export const timelineThumbnailCache = new TimelineThumbnailCache();
