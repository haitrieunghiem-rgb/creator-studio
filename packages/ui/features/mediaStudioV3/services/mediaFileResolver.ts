/** Suy ra MIME type khi nạp một media entry vào Studio V3. */
import type { EdlMediaEntry } from './edlToV3Project';

export function getMimeType(entry: EdlMediaEntry): string {
    const ext = entry.filePath.split('.').pop()?.toLowerCase() || '';
    if (entry.kind === 'image') {
        if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
        if (ext === 'webp') return 'image/webp';
        return 'image/png';
    }
    if (entry.kind === 'audio') {
        if (ext === 'mp3') return 'audio/mpeg';
        if (ext === 'wav') return 'audio/wav';
        if (ext === 'm4a') return 'audio/mp4';
        if (ext === 'aac') return 'audio/aac';
        return 'audio/mpeg';
    }
    if (ext === 'mp4') return 'video/mp4';
    if (ext === 'mov') return 'video/quicktime';
    if (ext === 'webm') return 'video/webm';
    if (ext === 'mkv') return 'video/x-matroska';
    return 'video/mp4';
}
