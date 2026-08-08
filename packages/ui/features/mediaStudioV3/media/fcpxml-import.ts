/**
 * Minimal FCPXML reader. Final Cut Pro XML is the de-facto interchange format
 * for timeline data — Premiere, DaVinci Resolve, and Final Cut all export it.
 * We don't try to reconstruct every effect/transition, just enough to recreate
 * the cut points and the media references so the user can re-link their assets.
 */

export interface FcpxmlClipRef {
	name: string;
	trackIndex: number;
	trackKind: "video" | "audio";
	startSec: number;
	durationSec: number;
	sourceInSec: number;
	assetId: string | null;
}

export interface FcpxmlAssetRef {
	id: string;
	name: string;
	src: string | null;
	durationSec: number | null;
	hasVideo: boolean;
	hasAudio: boolean;
}

export interface FcpxmlSummary {
	projectName: string;
	fps: number | null;
	width: number | null;
	height: number | null;
	clips: FcpxmlClipRef[];
	assets: FcpxmlAssetRef[];
	warnings: string[];
}

export function isFcpxmlFile({ file }: { file: File }): boolean {
	if (/\.fcpxml$/i.test(file.name)) return true;
	if (/\.xml$/i.test(file.name)) return true;
	return false;
}

export function isPremiereProjectFile({ file }: { file: File }): boolean {
	return /\.prproj$/i.test(file.name);
}

/**
 * FCPXML timing strings look like "12345/3000s" or "1.5s". Convert to seconds.
 */
function parseFcpDuration(raw: string | null | undefined): number {
	if (!raw) return 0;
	const trimmed = raw.trim();
	if (trimmed.endsWith("s")) {
		const body = trimmed.slice(0, -1);
		if (body.includes("/")) {
			const [num, den] = body.split("/").map(Number);
			if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
				return num / den;
			}
			return 0;
		}
		const v = Number(body);
		return Number.isFinite(v) ? v : 0;
	}
	const v = Number(trimmed);
	return Number.isFinite(v) ? v : 0;
}

function parseFps(formatRef: Element | null): number | null {
	if (!formatRef) return null;
	const dur = formatRef.getAttribute("frameDuration");
	if (!dur) return null;
	const seconds = parseFcpDuration(dur);
	if (seconds <= 0) return null;
	return Math.round(1 / seconds);
}

export async function readFcpxml({
	file,
}: {
	file: File;
}): Promise<FcpxmlSummary> {
	const text = await file.text();
	const parser = new DOMParser();
	const xml = parser.parseFromString(text, "application/xml");
	const parseError = xml.querySelector("parsererror");
	if (parseError) {
		throw new Error(
			`FCPXML parse error: ${parseError.textContent ?? "unknown"}`,
		);
	}

	const project = xml.querySelector("project, sequence, library project");
	const projectName =
		project?.getAttribute("name") ??
		file.name.replace(/\.(fcpxml|xml)$/i, "");

	const formats = new Map<string, Element>();
	for (const formatEl of Array.from(xml.querySelectorAll("format"))) {
		const id = formatEl.getAttribute("id");
		if (id) formats.set(id, formatEl);
	}

	const sequence = xml.querySelector("sequence");
	const sequenceFormatRef = sequence?.getAttribute("format") ?? null;
	const sequenceFormat = sequenceFormatRef
		? formats.get(sequenceFormatRef) ?? null
		: null;
	const fps = parseFps(sequenceFormat);
	const width = sequenceFormat
		? Number(sequenceFormat.getAttribute("width")) || null
		: null;
	const height = sequenceFormat
		? Number(sequenceFormat.getAttribute("height")) || null
		: null;

	const assets: FcpxmlAssetRef[] = [];
	for (const assetEl of Array.from(xml.querySelectorAll("asset"))) {
		const id = assetEl.getAttribute("id") ?? "";
		const name = assetEl.getAttribute("name") ?? id;
		const durationSec = parseFcpDuration(
			assetEl.getAttribute("duration"),
		);
		const mediaRep = assetEl.querySelector("media-rep");
		const src = mediaRep?.getAttribute("src") ?? null;
		const hasVideo = assetEl.getAttribute("hasVideo") === "1";
		const hasAudio = assetEl.getAttribute("hasAudio") === "1";
		assets.push({
			id,
			name,
			src,
			durationSec: durationSec > 0 ? durationSec : null,
			hasVideo,
			hasAudio,
		});
	}

	const warnings: string[] = [];
	const clips: FcpxmlClipRef[] = [];
	// `asset-clip`, `clip`, `ref-clip`, `video`, `audio` — Final Cut spec exposes
	// each clip kind separately. We walk the spine of every sequence.
	let trackIndex = 0;
	for (const spine of Array.from(xml.querySelectorAll("spine"))) {
		for (const child of Array.from(spine.children)) {
			const offsetSec = parseFcpDuration(child.getAttribute("offset"));
			const durationSec = parseFcpDuration(child.getAttribute("duration"));
			const sourceInSec = parseFcpDuration(child.getAttribute("start"));
			const ref = child.getAttribute("ref");
			const lane = Number(child.getAttribute("lane") ?? "0");
			const kind: "video" | "audio" =
				child.tagName === "audio" ? "audio" : "video";
			const name =
				child.getAttribute("name") ??
				(ref ? assets.find((a) => a.id === ref)?.name ?? ref : child.tagName);
			clips.push({
				name,
				trackIndex: lane === 0 ? trackIndex : lane,
				trackKind: kind,
				startSec: offsetSec,
				durationSec,
				sourceInSec,
				assetId: ref,
			});
		}
		trackIndex += 1;
	}

	if (assets.length === 0) {
		warnings.push("No <asset> entries found — FCPXML may be empty or proxy-only.");
	}
	if (clips.length === 0) {
		warnings.push("No clips found on any spine — nothing to import.");
	}

	return {
		projectName,
		fps,
		width,
		height,
		assets,
		clips,
		warnings,
	};
}

/**
 * Premiere `.prproj` files are zipped XML. We can only read shallow metadata
 * (project name + asset paths) — the timeline state is encoded in a proprietary
 * binary section we cannot reconstruct. This is best-effort only.
 */
export async function readPrprojSummary({
	file,
}: {
	file: File;
}): Promise<{
	projectName: string;
	hint: string;
	rawXmlBytes: number;
}> {
	// `.prproj` is a gzipped XML stream. We don't bundle pako, so we just inspect
	// the raw bytes and surface a guidance message. The user's actual import path
	// is "File → Export → Final Cut Pro XML" inside Premiere.
	const buf = await file.arrayBuffer();
	return {
		projectName: file.name.replace(/\.prproj$/i, ""),
		hint: "Premiere project files (.prproj) cannot be opened directly. From Premiere: File → Export → Final Cut Pro XML, then drop the .fcpxml here.",
		rawXmlBytes: buf.byteLength,
	};
}
