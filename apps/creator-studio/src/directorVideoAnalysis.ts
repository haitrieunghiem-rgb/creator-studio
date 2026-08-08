import {
  BaseDirectory,
  mkdir,
  stat,
  writeFile,
} from '@tauri-apps/plugin-fs';
import type { CreatorProject, MediaAsset } from './contracts';
import {
  analyzeDirectorVideos,
  VIDEO_ANALYSIS_CELL_HEIGHT as CELL_HEIGHT,
  VIDEO_ANALYSIS_CELL_WIDTH as CELL_WIDTH,
  type AnalyzedVideo,
} from './directorVideoSampler';

const MAX_ANALYZED_VIDEOS = 48;
const VIDEOS_PER_SHEET = 12;
const COLUMNS = 4;
const MAX_CONTACT_SHEET_BYTES = 1024 * 1024;

export type VideoAnalysisCell = {
  label: number;
  assetId: string;
  sampleTimesSec: number[];
  error?: string;
};

export type VideoAnalysisSource = {
  assetId: string;
  path: string;
  sizeBytes: number;
  modifiedAtMs: number;
};

export type VideoAnalysisManifest = {
  version: 1;
  status: 'building' | 'ready';
  totalVideoAssets: number;
  analyzedVideoAssets: number;
  attemptedVideoAssets: number;
  truncated: boolean;
  fingerprint: string;
  sources: VideoAnalysisSource[];
  sheets: Array<{ fileName: string; sha256: string; cells: VideoAnalysisCell[] }>;
};

export function selectEvenlySpacedVideos(
  videos: MediaAsset[],
  limit = MAX_ANALYZED_VIDEOS,
): MediaAsset[] {
  if (videos.length <= limit) return [...videos];
  if (limit <= 1) return videos.slice(0, Math.max(0, limit));
  return Array.from({ length: limit }, (_, index) => (
    videos[Math.round(index * (videos.length - 1) / (limit - 1))]
  ));
}

function chunks<T>(items: T[], size: number): T[][] {
  const output: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    output.push(items.slice(index, index + size));
  }
  return output;
}

function canvasBlob(canvas: HTMLCanvasElement, quality = 0.78): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('Không mã hóa được contact sheet')),
      'image/jpeg',
      quality,
    );
  });
}

function drawAnalyzedCell({
  analysis,
  context,
  cellIndex,
}: {
  analysis: AnalyzedVideo;
  context: CanvasRenderingContext2D;
  cellIndex: number;
}): void {
  const column = cellIndex % COLUMNS;
  const row = Math.floor(cellIndex / COLUMNS);
  const x = column * CELL_WIDTH;
  const y = row * CELL_HEIGHT;
  const frameHeight = CELL_HEIGHT - 30;
  const frameWidth = CELL_WIDTH / Math.max(1, analysis.frames.length);
  for (const [frameIndex, frame] of analysis.frames.entries()) {
    context.drawImage(frame, x + frameIndex * frameWidth, y, frameWidth, frameHeight);
    context.fillStyle = 'rgba(0, 0, 0, .72)';
    context.fillRect(x + frameIndex * frameWidth + 4, y + 4, 46, 18);
    context.fillStyle = '#ffffff';
    context.font = '600 11px system-ui';
    context.fillText(
      `${analysis.sampleTimesSec[frameIndex]?.toFixed(1) ?? '?'}s`,
      x + frameIndex * frameWidth + 8,
      y + 17,
    );
  }
  if (analysis.error) {
    context.fillStyle = '#351a20';
    context.fillRect(x, y, CELL_WIDTH, frameHeight);
  }
  context.fillStyle = '#0b0c10';
  context.fillRect(x, y + frameHeight, CELL_WIDTH, 30);
  context.fillStyle = analysis.error ? '#ef9aa6' : '#ffffff';
  context.font = '600 17px system-ui';
  context.fillText(
    `#${analysis.label}${analysis.error ? ' · không đọc được' : ''}`,
    x + 10,
    y + frameHeight + 21,
  );
}

async function analysisFingerprint(sources: VideoAnalysisSource[]): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(sources)),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 12);
}

async function buildSourceEvidence(videos: MediaAsset[]): Promise<VideoAnalysisSource[]> {
  return Promise.all(videos.map(async (asset) => {
    const info = await stat(asset.path);
    const modifiedAtMs = info.mtime?.getTime();
    if (!info.isFile
      || info.size !== asset.sizeBytes
      || modifiedAtMs === undefined
      || !Number.isFinite(modifiedAtMs)) {
      throw new Error(`Video đã thay đổi; hãy quét lại Library: ${asset.name}`);
    }
    return {
      assetId: asset.id,
      path: asset.path,
      sizeBytes: info.size,
      modifiedAtMs,
    };
  }));
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function writeManifest(
  runtimeDir: string,
  manifest: VideoAnalysisManifest,
): Promise<void> {
  await writeFile(
    `${runtimeDir}/manifest.json`,
    new TextEncoder().encode(JSON.stringify(manifest)),
    { baseDir: BaseDirectory.Data },
  );
}

export async function prepareDirectorVideoAnalysis(
  project: CreatorProject,
): Promise<VideoAnalysisManifest> {
  const videos = project.assets.filter((asset) => asset.kind === 'video');
  const selected = selectEvenlySpacedVideos(videos);
  const runtimeDir = `creator-studio/projects/${project.id}/.runtime/media-analysis`;
  await mkdir(runtimeDir, { baseDir: BaseDirectory.Data, recursive: true });
  const sources = await buildSourceEvidence(selected);
  const fingerprint = await analysisFingerprint(sources);
  const buildingManifest: VideoAnalysisManifest = {
    version: 1,
    status: 'building',
    totalVideoAssets: videos.length,
    analyzedVideoAssets: 0,
    attemptedVideoAssets: selected.length,
    truncated: selected.length < videos.length,
    fingerprint,
    sources,
    sheets: [],
  };
  await writeManifest(runtimeDir, buildingManifest);

  const analyses = await analyzeDirectorVideos(selected);
  const manifest: VideoAnalysisManifest = {
    ...buildingManifest,
    status: 'ready',
    analyzedVideoAssets: analyses.filter((analysis) => !analysis.error).length,
  };

  for (const [sheetIndex, sheetAnalyses] of chunks(analyses, VIDEOS_PER_SHEET).entries()) {
    const canvas = document.createElement('canvas');
    canvas.width = CELL_WIDTH * COLUMNS;
    canvas.height = CELL_HEIGHT * Math.ceil(sheetAnalyses.length / COLUMNS);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D không khả dụng để phân tích video');
    context.fillStyle = '#08090b';
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (const [cellIndex, analysis] of sheetAnalyses.entries()) {
      drawAnalyzedCell({ analysis, context, cellIndex });
    }
    const fileName = `video-contact-${sheetIndex + 1}.jpg`;
    let bytes = new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer());
    if (bytes.byteLength > MAX_CONTACT_SHEET_BYTES) {
      bytes = new Uint8Array(await (await canvasBlob(canvas, 0.55)).arrayBuffer());
    }
    if (bytes.byteLength > MAX_CONTACT_SHEET_BYTES) {
      throw new Error(`Contact sheet ${sheetIndex + 1} vượt giới hạn 1 MiB`);
    }
    await writeFile(`${runtimeDir}/${fileName}`, bytes, { baseDir: BaseDirectory.Data });
    manifest.sheets.push({
      fileName,
      sha256: await sha256(bytes),
      cells: sheetAnalyses.map(({ frames: _frames, ...cell }) => cell),
    });
  }

  await writeManifest(runtimeDir, manifest);
  return manifest;
}
