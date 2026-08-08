/** Barrel — public API giữ nguyên; logic tách audioDecode / audioCollect / audioMix. */
export {
	extractPeakRange,
	getSampleBucketRange,
	extractRmsBuckets,
	extractRmsRange,
} from "./audioWaveform";

export {
	createAudioContext,
	decodeAudioToFloat32,
	type DecodedAudio,
} from "./audioDecode";

export {
	collectAudibleCandidates,
	timelineHasAudio,
	collectAudioElements,
	collectAudioMixSources,
	collectAudioClips,
	type CollectedAudioElement,
	type AudibleElementCandidate,
	type AudioClipSource,
} from "./audioCollect";

export {
	EXPORT_SAMPLE_RATE,
	createTimelineAudioBuffer,
} from "./audioMix";
