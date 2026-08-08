import type { QuickDrawTool } from './quick-tool-model';

export function QuickToolIllustration({ tool }: { tool: QuickDrawTool }) {
	const blink = tool.endsWith('-blink');
	const rectangle = tool.includes('rectangle') || tool === 'pixelate-region';
	const ellipse = tool.includes('ellipse');

	return (
		<svg data-quick-tool-illustration viewBox="0 0 96 54" aria-hidden="true">
			<rect className="quick-tool-illustration__frame" x=".5" y=".5" width="95" height="53" rx="5" />
			<path className="quick-tool-illustration__horizon" d="M8 39h80" />
			{tool === 'paint-brush' || tool === 'paint-eraser' || tool === 'clone-stamp' || tool === 'healing-brush' ? (
				<><path className="quick-tool-illustration__subject" d="M20 34c8-20 18 15 28-5s18 10 28-8" /><circle className="quick-tool-illustration__accent" cx="76" cy="21" r="5" /></>
			) : tool === 'lasso-mask' ? (
				<path className="quick-tool-illustration__accent" strokeDasharray="4 3" d="M24 34c-9-15 7-27 26-23 20 4 29 20 14 31-12 8-33 5-40-8Z" />
			) : tool === 'arrow' || tool === 'motion-path' ? (
				<><path className="quick-tool-illustration__accent" d="M20 37C36 33 49 20 73 17" /><path className="quick-tool-illustration__accent" d="m65 12 9 5-6 8" /></>
			) : tool === 'underline' ? (
				<><path className="quick-tool-illustration__text" d="M23 18h48M29 27h36" /><path className="quick-tool-illustration__accent" d="M25 34h44" /></>
			) : tool === 'blur-region' || tool === 'pixelate-region' || tool === 'redact-rectangle' ? (
				<><rect className={`quick-tool-illustration__region quick-tool-illustration__region--${tool}`} x="29" y="13" width="38" height="27" rx="3" /><path className="quick-tool-illustration__subject" d="M42 34v-6c0-5 3-9 6-9s6 4 6 9v6" /></>
			) : tool === 'highlight-rectangle' ? (
				<><path className="quick-tool-illustration__text" d="M19 18h58M24 27h47M19 36h55" /><rect className="quick-tool-illustration__highlight" x="20" y="22" width="54" height="10" rx="2" /></>
			) : tool === 'zoom-region' ? (
				<><rect className="quick-tool-illustration__accent" x="31" y="12" width="34" height="28" rx="3" /><path className="quick-tool-illustration__accent" d="m24 17 7-5m-7 5v-6m48 26-7 4m7-4v6" /></>
			) : ellipse || rectangle ? (
				<><rect className="quick-tool-illustration__subject" x="38" y="17" width="20" height="23" rx="8" />{ellipse ? <ellipse className="quick-tool-illustration__accent" cx="48" cy="27" rx="24" ry="17" /> : <rect className="quick-tool-illustration__accent" x="21" y="9" width="54" height="36" rx="3" />}{blink ? <path className="quick-tool-illustration__blink" d="m16 9-5-4m69 4 5-4M14 43l-5 4m73-4 5 4" /> : null}</>
			) : null}
		</svg>
	);
}
