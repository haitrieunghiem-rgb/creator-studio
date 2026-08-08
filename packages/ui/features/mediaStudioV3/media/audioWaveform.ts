/**
 * Waveform peak/RMS helpers — tách khỏi audio.ts (Phase 2).
 */
import type { SampleBucket } from "@v3/media/waveform-summary";
import { computeRmsBuckets } from "@v3/media/waveform-summary";

export function getSampleBucketRange({
	startSample,
	endSample,
	bucketIndex,
	bucketCount,
}: {
	startSample: number;
	endSample: number;
	bucketIndex: number;
	bucketCount: number;
}): { bucketStart: number; bucketEnd: number } {
	const rangeLength = Math.max(0, endSample - startSample);
	const bucketStart = startSample + Math.floor((bucketIndex * rangeLength) / bucketCount);
	const bucketEnd = startSample + Math.floor(((bucketIndex + 1) * rangeLength) / bucketCount);
	return { bucketStart, bucketEnd: Math.max(bucketStart, bucketEnd) };
}

function collectPeakRange({
	buffer,
	count,
	startSample,
	endSample,
}: {
	buffer: AudioBuffer;
	count: number;
	startSample: number;
	endSample: number;
}): Float32Array {
	const channels = buffer.numberOfChannels;
	const peaks = new Float32Array(count);
	for (let c = 0; c < channels; c++) {
		const data = buffer.getChannelData(c);
		for (let i = 0; i < count; i++) {
			const { bucketStart: start, bucketEnd: end } = getSampleBucketRange({
				startSample, endSample, bucketIndex: i, bucketCount: count,
			});
			for (let j = start; j < end; j++) {
				const abs = Math.abs(data[j]);
				if (abs > peaks[i]) peaks[i] = abs;
			}
		}
	}
	return peaks;
}

export function extractPeakRange({
	buffer,
	count,
	startSample,
	endSample,
}: {
	buffer: AudioBuffer;
	count: number;
	startSample: number;
	endSample: number;
}): number[] {
	return Array.from(collectPeakRange({ buffer, count, startSample, endSample }));
}

export function extractRmsBuckets({
	buffer,
	buckets,
}: {
	buffer: AudioBuffer;
	buckets: SampleBucket[];
}): number[] {
	return computeRmsBuckets({ buffer, buckets });
}

export function extractRmsRange({
	buffer,
	count,
	startSample,
	endSample,
}: {
	buffer: AudioBuffer;
	count: number;
	startSample: number;
	endSample: number;
}): number[] {
	return extractRmsBuckets({
		buffer,
		buckets: Array.from({ length: count }, (_, bucketIndex) =>
			getSampleBucketRange({ startSample, endSample, bucketIndex, bucketCount: count }),
		),
	});
}
