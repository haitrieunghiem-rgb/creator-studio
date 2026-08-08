import type {
	ParseSubtitleResult,
	SubtitleCue,
	SubtitleStyleOverrides,
} from "./types";
import {
	ASS_DEFAULT_PLAY_RES_X,
	ASS_DEFAULT_PLAY_RES_Y,
	STYLE_SECTION_NAMES,
	type AssScriptInfo,
	type AssStyleRecord,
} from "./assConstants";
import {
	mapFieldsToRecord,
	parseAssFormat,
	parseAssTimestamp,
	splitAssFields,
	stripAssText,
} from "./assParseHelpers";
import { mapAssStyleToSubtitleStyle } from "./assStyleMap";

export function parseAss({ input }: { input: string }): ParseSubtitleResult {
	const normalized = input.replace(/\r\n?/g, "\n").trim();
	if (!normalized) {
		return {
			captions: [],
			skippedCueCount: 0,
			warnings: [],
		};
	}

	const scriptInfo: AssScriptInfo = {
		playResX: ASS_DEFAULT_PLAY_RES_X,
		playResY: ASS_DEFAULT_PLAY_RES_Y,
	};
	const warnings = new Set<string>();
	const styles = new Map<string, SubtitleStyleOverrides>();
	const captions: SubtitleCue[] = [];

	let currentSection = "";
	let styleFormat: string[] | null = null;
	let eventFormat: string[] | null = null;
	let skippedCueCount = 0;
	let strippedInlineTagCueCount = 0;
	let skippedNonDialogueEventCount = 0;
	let ignoredEffectCount = 0;
	let missingStyleCueCount = 0;
	let usesHeavilyUnsupportedStyles = false;

	for (const rawLine of normalized.split("\n")) {
		const line = rawLine.trim();
		if (!line || line.startsWith(";")) {
			continue;
		}

		const sectionMatch = line.match(/^\[(.+)\]$/);
		if (sectionMatch) {
			currentSection = sectionMatch[1].trim().toLowerCase();
			continue;
		}

		if (currentSection === "script info") {
			const [rawKey, ...rest] = line.split(":");
			if (!rawKey || rest.length === 0) continue;

			const key = rawKey.trim().toLowerCase();
			const value = rest.join(":").trim();
			const parsedValue = parseFloat(value);

			if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
				continue;
			}

			if (key === "playresx") {
				scriptInfo.playResX = parsedValue;
			}
			if (key === "playresy") {
				scriptInfo.playResY = parsedValue;
			}
			continue;
		}

		if (STYLE_SECTION_NAMES.has(currentSection)) {
			if (line.startsWith("Format:")) {
				styleFormat = parseAssFormat({ line });
				continue;
			}

			if (line.startsWith("Style:") && styleFormat) {
				const values = splitAssFields({
					value: line.slice("Style:".length).trim(),
					expectedFieldCount: styleFormat.length,
				});
				if (values.length !== styleFormat.length) {
					continue;
				}

				const record = mapFieldsToRecord<AssStyleRecord>({
					fields: styleFormat,
					values,
				});
				if (!record.name) {
					continue;
				}

				const mappedStyle = mapAssStyleToSubtitleStyle({
					style: record,
					scriptInfo,
				});
				usesHeavilyUnsupportedStyles ||= mappedStyle.hasUnsupportedFeatures;
				styles.set(record.name.toLowerCase(), mappedStyle.style);
			}
			continue;
		}

		if (currentSection !== "events") {
			continue;
		}

		if (line.startsWith("Format:")) {
			eventFormat = parseAssFormat({ line });
			continue;
		}

		if (!eventFormat) {
			continue;
		}

		if (line.startsWith("Dialogue:")) {
			const values = splitAssFields({
				value: line.slice("Dialogue:".length).trim(),
				expectedFieldCount: eventFormat.length,
			});
			if (values.length !== eventFormat.length) {
				skippedCueCount += 1;
				continue;
			}

			const record = mapFieldsToRecord<Record<string, string>>({
				fields: eventFormat,
				values,
			});
			const startTime = parseAssTimestamp({ input: record.start });
			const endTime = parseAssTimestamp({ input: record.end });
			const duration = endTime - startTime;
			if (
				!Number.isFinite(startTime) ||
				!Number.isFinite(endTime) ||
				duration <= 0
			) {
				skippedCueCount += 1;
				continue;
			}

			const strippedText = stripAssText({
				input: record.text ?? "",
			});
			strippedInlineTagCueCount += strippedText.hadInlineTags ? 1 : 0;
			if (!strippedText.text) {
				skippedCueCount += 1;
				continue;
			}

			if (record.effect?.trim()) {
				ignoredEffectCount += 1;
			}

			const referencedStyleName = record.style?.trim().toLowerCase();
			const referencedStyle = referencedStyleName
				? styles.get(referencedStyleName)
				: undefined;
			if (referencedStyleName && !referencedStyle) {
				missingStyleCueCount += 1;
			}
			const style = referencedStyle ?? styles.get("default");

			captions.push({
				text: strippedText.text,
				startTime,
				duration,
				style,
			});
			continue;
		}

		if (line.includes(":")) {
			skippedNonDialogueEventCount += 1;
		}
	}

	if (strippedInlineTagCueCount > 0) {
		warnings.add(
			`Stripped unsupported ASS inline override tags from ${strippedInlineTagCueCount} subtitle cue(s).`,
		);
	}

	if (ignoredEffectCount > 0) {
		warnings.add(
			`Ignored ASS event effects in ${ignoredEffectCount} subtitle cue(s).`,
		);
	}

	if (missingStyleCueCount > 0) {
		warnings.add(
			`Fell back to default subtitle styling for ${missingStyleCueCount} cue(s) that referenced missing ASS styles.`,
		);
	}

	if (skippedNonDialogueEventCount > 0) {
		warnings.add(
			`Ignored ${skippedNonDialogueEventCount} non-dialogue ASS event(s).`,
		);
	}

	if (usesHeavilyUnsupportedStyles) {
		warnings.add(
			"Ignored unsupported ASS style features such as outline, shadow, rotation, or scaling.",
		);
	}

	return {
		captions,
		skippedCueCount,
		warnings: [...warnings],
	};
}
