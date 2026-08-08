export type TimeRange = { startSec: number; endSec: number };
export type LoudnessWindow = TimeRange & { rms: number };
export type VisualFrame = {
  timeSec: number;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
};
export type StabilizationOffset = { timeSec: number; x: number; y: number };
export type HighlightWindow = TimeRange & {
  score: number;
  motionScore: number;
  audioScore: number;
  cutScore: number;
};

const round = (value: number) => Math.round(value * 1_000) / 1_000;

function sampleTimesAtRate(durationSec: number, samplesPerSec: number, limit: number): number[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [];
  const count = Math.min(limit, Math.max(1, Math.ceil(durationSec * samplesPerSec)));
  const intervalSec = durationSec / count;
  return Array.from({ length: count }, (_, index) => round((index + 0.5) * intervalSec));
}

export function highlightCoarseSampleTimes(durationSec: number): number[] {
  const samplesPerSec = durationSec <= 15 ? 6 : durationSec <= 60 ? 3 : 2;
  return sampleTimesAtRate(durationSec, samplesPerSec, 240);
}

export function highlightRefinementSampleTimes(
  windows: readonly HighlightWindow[],
  durationSec: number,
  coarseTimes: readonly number[] = [],
): number[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [];
  const samplesPerSec = durationSec <= 15 ? 12 : durationSec <= 90 ? 8 : 6;
  const maxWindows = durationSec <= 90 ? 4 : 3;
  const coarse = new Set(coarseTimes.map(round));
  const refined = new Set<number>();
  for (const window of [...windows]
    .sort((left, right) => right.score - left.score)
    .slice(0, maxWindows)) {
    const startSec = Math.max(0, Math.min(durationSec, window.startSec));
    const endSec = Math.max(startSec, Math.min(durationSec, window.endSec));
    const intervalSec = 1 / samplesPerSec;
    for (let timeSec = startSec + intervalSec / 2; timeSec < endSec; timeSec += intervalSec) {
      const sampled = round(timeSec);
      if (!coarse.has(sampled)) refined.add(sampled);
    }
  }
  return [...refined].sort((left, right) => left - right);
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
    : (sorted[middle] ?? 0);
}

function frameDifference(left: VisualFrame, right: VisualFrame): number {
  const length = Math.min(left.rgba.length, right.rgba.length);
  if (length < 4) return 0;
  let difference = 0;
  let channels = 0;
  for (let index = 0; index + 2 < length; index += 4) {
    difference += Math.abs(left.rgba[index] - right.rgba[index]);
    difference += Math.abs(left.rgba[index + 1] - right.rgba[index + 1]);
    difference += Math.abs(left.rgba[index + 2] - right.rgba[index + 2]);
    channels += 3;
  }
  return difference / Math.max(1, channels * 255);
}

export function detectSceneCuts(frames: VisualFrame[]): number[] {
  if (frames.length < 2) return [];
  const differences = frames.slice(1).map((frame, index) => (
    frameDifference(frames[index], frame)
  ));
  const center = median(differences);
  const deviation = median(differences.map((value) => Math.abs(value - center)));
  const threshold = Math.max(0.12, center + Math.max(0.04, deviation * 3));
  const cuts: number[] = [];
  for (let index = 0; index < differences.length; index += 1) {
    const timeSec = frames[index + 1].timeSec;
    if (
      differences[index] >= threshold
      && timeSec - (cuts.at(-1) ?? -Infinity) >= 0.6
    ) cuts.push(round(timeSec));
  }
  return cuts;
}

function normalized(value: number, maximum: number): number {
  return maximum > 0 ? Math.min(1, Math.max(0, value / maximum)) : 0;
}

function average(values: number[]): number {
  return values.length > 0
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : 0;
}

export function rankHighlightWindows(
  frames: VisualFrame[],
  loudness: LoudnessWindow[],
  durationSec: number,
  limit = 8,
): HighlightWindow[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0 || limit <= 0) return [];
  const windowSec = Math.min(4.5, durationSec);
  const stepSec = Math.max(0.5, windowSec / 2);
  const starts: number[] = [];
  for (let start = 0; start < durationSec - 0.05; start += stepSec) {
    starts.push(Math.min(start, Math.max(0, durationSec - windowSec)));
  }
  starts.push(Math.max(0, durationSec - windowSec));
  const uniqueStarts = [...new Set(starts.map(round))];
  const differences = frames.slice(1).map((right, index) => ({
    timeSec: right.timeSec,
    value: frameDifference(frames[index], right),
  }));
  const cuts = detectSceneCuts(frames);
  const raw = uniqueStarts.map((startSec) => {
    const endSec = Math.min(durationSec, startSec + windowSec);
    return {
      startSec,
      endSec: round(endSec),
      motion: average(differences
        .filter(({ timeSec }) => timeSec >= startSec && timeSec < endSec)
        .map(({ value }) => value)),
      audio: average(loudness
        .filter((window) => window.endSec > startSec && window.startSec < endSec)
        .map(({ rms }) => rms)),
      cuts: cuts.filter((cut) => cut >= startSec && cut < endSec).length,
    };
  });
  const maxMotion = Math.max(0, ...raw.map(({ motion }) => motion));
  const maxAudio = Math.max(0, ...raw.map(({ audio }) => audio));
  const maxCuts = Math.max(0, ...raw.map(({ cuts: count }) => count));
  const ranked = raw.map((item): HighlightWindow => {
    const motionScore = normalized(item.motion, maxMotion);
    const audioScore = normalized(item.audio, maxAudio);
    const cutScore = normalized(item.cuts, maxCuts);
    return {
      startSec: item.startSec,
      endSec: item.endSec,
      score: round((motionScore * 0.55 + audioScore * 0.3 + cutScore * 0.15) * 100),
      motionScore: round(motionScore),
      audioScore: round(audioScore),
      cutScore: round(cutScore),
    };
  }).sort((left, right) => right.score - left.score || left.startSec - right.startSec);

  const selected: HighlightWindow[] = [];
  for (const candidate of ranked) {
    const overlapsTooMuch = selected.some((current) => (
      Math.min(current.endSec, candidate.endSec)
      - Math.max(current.startSec, candidate.startSec) > windowSec / 2
    ));
    if (!overlapsTooMuch) selected.push(candidate);
    if (selected.length >= limit) break;
  }
  return selected;
}

export function detectKeepRanges(
  windows: LoudnessWindow[],
  durationSec: number,
): TimeRange[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0 || windows.length === 0) {
    return durationSec > 0 ? [{ startSec: 0, endSec: durationSec }] : [];
  }
  const audible = windows.filter((window) => window.rms > 0.008);
  if (audible.length === 0) return [{ startSec: 0, endSec: durationSec }];
  const silent: TimeRange[] = [];
  let start: number | null = null;
  for (const [index, window] of windows.entries()) {
    if (window.rms <= 0.008 && start === null) start = window.startSec;
    const endsSilence = window.rms > 0.008 || index === windows.length - 1;
    if (start !== null && endsSilence) {
      const end = window.rms > 0.008 ? window.startSec : window.endSec;
      if (end - start >= 0.5) silent.push({ startSec: start, endSec: end });
      start = null;
    }
  }
  if (silent.length === 0) return [{ startSec: 0, endSec: durationSec }];
  const keep: TimeRange[] = [];
  let cursor = 0;
  for (const range of silent) {
    const left = Math.min(durationSec, range.startSec + 0.08);
    const right = Math.max(0, range.endSec - 0.08);
    if (left - cursor >= 0.1) keep.push({ startSec: round(cursor), endSec: round(left) });
    cursor = Math.max(cursor, right);
  }
  if (durationSec - cursor >= 0.1) {
    keep.push({ startSec: round(cursor), endSec: round(durationSec) });
  }
  return keep.length > 0 ? keep : [{ startSec: 0, endSec: durationSec }];
}

export function splitRangesAtCuts(ranges: TimeRange[], cutsSec: number[]): TimeRange[] {
  return ranges.flatMap((range) => {
    const points = cutsSec
      .filter((cut) => cut > range.startSec + 0.05 && cut < range.endSec - 0.05)
      .sort((left, right) => left - right);
    const boundaries = [range.startSec, ...points, range.endSec];
    return boundaries.slice(0, -1).map((startSec, index) => ({
      startSec: round(startSec),
      endSec: round(boundaries[index + 1]),
    }));
  });
}

function lightCentroid(frame: VisualFrame): { x: number; y: number } {
  let weight = 0;
  let xTotal = 0;
  let yTotal = 0;
  for (let pixel = 0; pixel * 4 + 2 < frame.rgba.length; pixel += 1) {
    const offset = pixel * 4;
    const light = (frame.rgba[offset] + frame.rgba[offset + 1] + frame.rgba[offset + 2]) / 765;
    const x = pixel % frame.width;
    const y = Math.floor(pixel / frame.width);
    weight += light;
    xTotal += x * light;
    yTotal += y * light;
  }
  return weight > 0
    ? { x: xTotal / weight, y: yTotal / weight }
    : { x: (frame.width - 1) / 2, y: (frame.height - 1) / 2 };
}

export function stabilizationOffsets(
  frames: VisualFrame[],
  canvasWidth: number,
  canvasHeight: number,
): StabilizationOffset[] {
  if (frames.length === 0) return [];
  const baseline = lightCentroid(frames[0]);
  return frames.map((frame) => {
    const centroid = lightCentroid(frame);
    const x = (baseline.x - centroid.x) * (canvasWidth / Math.max(1, frame.width));
    const y = (baseline.y - centroid.y) * (canvasHeight / Math.max(1, frame.height));
    return {
      timeSec: round(frame.timeSec),
      x: round(Math.max(-48, Math.min(48, x))),
      y: round(Math.max(-27, Math.min(27, y))),
    };
  });
}
