import type { TemporalEvidenceCell } from './temporalEvidenceContract';
import {
  MAX_TEMPORAL_SHEET_BYTES,
  TEMPORAL_CELL_FOOTER_HEIGHT,
  TEMPORAL_COLUMNS,
  TEMPORAL_FRAME_COUNT,
  TEMPORAL_FRAME_HEIGHT,
  TEMPORAL_FRAME_WIDTH,
  TEMPORAL_SHEET_WIDTH,
} from './temporalEvidenceLimits';
import type { TemporalSampledVideo } from './temporalVideoSampler';

export { MAX_TEMPORAL_SHEET_BYTES } from './temporalEvidenceLimits';

const JPEG_QUALITIES = [0.82, 0.68, 0.52, 0.38] as const;
const ROWS = Math.ceil(TEMPORAL_FRAME_COUNT / TEMPORAL_COLUMNS);
export const TEMPORAL_SHEET_HEIGHT = ROWS
  * (TEMPORAL_FRAME_HEIGHT + TEMPORAL_CELL_FOOTER_HEIGHT);

export type RenderedTemporalSheet = {
  bytes: Uint8Array;
  cells: TemporalEvidenceCell[];
};

export async function encodeJpegWithinLimit(
  encode: (quality: number) => Promise<Uint8Array>,
): Promise<Uint8Array> {
  for (const quality of JPEG_QUALITIES) {
    const bytes = await encode(quality);
    if (bytes.byteLength > 0 && bytes.byteLength <= MAX_TEMPORAL_SHEET_BYTES) return bytes;
  }
  throw new Error('Temporal contact sheet vượt giới hạn 1 MiB');
}

function canvasJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error('Không mã hóa được temporal contact sheet'));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/jpeg', quality);
  });
}

function drawError(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  error: string,
): void {
  context.fillStyle = '#351a20';
  context.fillRect(x, y, TEMPORAL_FRAME_WIDTH, TEMPORAL_FRAME_HEIGHT);
  context.fillStyle = '#ef9aa6';
  context.font = '600 15px system-ui';
  context.fillText('KHÔNG CÓ EVIDENCE', x + 16, y + 82);
  context.font = '12px ui-monospace';
  context.fillText(error, x + 16, y + 105);
}

function drawFooter(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: TemporalEvidenceCell,
): void {
  context.fillStyle = '#0b0c10';
  context.fillRect(
    x,
    y + TEMPORAL_FRAME_HEIGHT,
    TEMPORAL_FRAME_WIDTH,
    TEMPORAL_CELL_FOOTER_HEIGHT,
  );
  context.fillStyle = cell.status === 'decoded' ? '#ffffff' : '#ef9aa6';
  context.font = '600 15px ui-monospace';
  const time = cell.timestampSec === null ? 'không có timestamp' : `${cell.timestampSec.toFixed(3)}s`;
  context.fillText(
    `${cell.candidateId ?? '--'} · ${String(cell.index).padStart(2, '0')} · ${time}`,
    x + 10,
    y + TEMPORAL_FRAME_HEIGHT + 21,
  );
}

export async function renderTemporalContactSheet(
  sampled: TemporalSampledVideo,
): Promise<RenderedTemporalSheet> {
  const canvas = document.createElement('canvas');
  canvas.width = TEMPORAL_SHEET_WIDTH;
  canvas.height = TEMPORAL_SHEET_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D không khả dụng cho temporal evidence');
  context.fillStyle = '#08090b';
  context.fillRect(0, 0, canvas.width, canvas.height);

  const cells: TemporalEvidenceCell[] = [];
  for (const [index, sampledCell] of sampled.cells.entries()) {
    const column = index % TEMPORAL_COLUMNS;
    const row = Math.floor(index / TEMPORAL_COLUMNS);
    const x = column * TEMPORAL_FRAME_WIDTH;
    const y = row * (TEMPORAL_FRAME_HEIGHT + TEMPORAL_CELL_FOOTER_HEIGHT);
    let cell: TemporalEvidenceCell = {
      index: sampledCell.index,
      candidateId: sampledCell.candidateId,
      timestampSec: sampledCell.timestampSec,
      status: sampledCell.status,
      ...(sampledCell.error ? { error: sampledCell.error } : {}),
    };
    if (sampledCell.status === 'decoded' && sampledCell.frame) {
      try {
        context.drawImage(
          sampledCell.frame,
          x,
          y,
          TEMPORAL_FRAME_WIDTH,
          TEMPORAL_FRAME_HEIGHT,
        );
      } catch {
        cell = { ...cell, status: 'error', error: 'decode-failed' };
        drawError(context, x, y, 'decode-failed');
      }
    } else {
      drawError(context, x, y, sampledCell.error ?? 'frame-unavailable');
    }
    drawFooter(context, x, y, cell);
    cells.push(cell);
  }
  const bytes = await encodeJpegWithinLimit((quality) => canvasJpeg(canvas, quality));
  return { bytes, cells };
}
