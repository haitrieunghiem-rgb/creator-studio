import { parseBodyHtml } from './parseBody';

const FONT_STACK = "'Saira', 'Segoe UI', sans-serif";

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

interface CopyArgs {
  /** Script meta — title/source/info hiển thị ở head copy. */
  title?: string;
  source?: string;
  info?: string;
  /** Source-of-truth body HTML từ ScriptParagraphEditor. */
  bodyHtml: string;
  /** AI-generated section titles, indexed theo section order. */
  sectionTitles?: string[];
  /** AI-generated sentence texts, flatten qua tất cả sections. */
  sentenceTexts?: string[];
}

/**
 * Build HTML table → copy clipboard với font Saira.
 * Layout (match ảnh user):
 *   - Head meta rows (title/source/info, colspan=3)
 *   - Per section: 1 row tiêu đề (colspan=3, bg cream); mỗi sentence: row 3 cột.
 *   - Cols: drive link | sentence | AI text.
 * Excel/Sheets honor inline `style="font-family"` trên td.
 */
export async function copyScriptToExcel({
  title, source, info, bodyHtml, sectionTitles = [], sentenceTexts = [],
}: CopyArgs): Promise<void> {
  const sections = parseBodyHtml(bodyHtml);

  const fontStyle = `font-family: ${FONT_STACK};`;
  const tdBase = `style="${fontStyle} padding: 6px 10px; vertical-align: top; border: 1px solid #d0d0d0;"`;
  const headRowStyle = `style="${fontStyle} padding: 6px 10px; background-color: #fef9c3; font-weight: 600; text-align: center; border: 1px solid #d0d0d0;"`;
  const metaStyle = `style="${fontStyle} padding: 6px 10px; background-color: #f3f4f6; border: 1px solid #d0d0d0;"`;

  let html = `<style>* { font-family: ${FONT_STACK}; }</style>`;
  html += `<table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; ${fontStyle}">`;
  if (title) html += `<tr><td colspan="3" ${metaStyle}><b>${escapeHtml(title)}</b></td></tr>`;
  if (source) html += `<tr><td colspan="3" ${metaStyle}>Quay source: ${escapeHtml(source)}</td></tr>`;
  if (info) html += `<tr><td colspan="3" ${metaStyle}>${escapeHtml(info).replace(/\n/g, '<br>')}</td></tr>`;
  html += `<tr><td colspan="3" ${headRowStyle}>BRIEFING</td></tr>`;

  let flatIdx = 0;
  sections.forEach((section, secIdx) => {
    const secTitle = (sectionTitles[secIdx] || '').trim() || `SECTION ${secIdx + 1}`;
    html += `<tr><td colspan="3" ${headRowStyle}>${escapeHtml(secTitle)}</td></tr>`;
    section.sentences.forEach((sent) => {
      const drive = sent.driveLink ? `<a href="${escapeHtml(sent.driveLink)}">${escapeHtml(sent.driveLink)}</a>` : '';
      const text = (sentenceTexts[flatIdx] || '').trim();
      html += `<tr>`;
      html += `<td ${tdBase}>${drive}</td>`;
      html += `<td ${tdBase}>${escapeHtml(sent.plainText)}</td>`;
      html += `<td ${tdBase}>${escapeHtml(text)}</td>`;
      html += `</tr>`;
      flatIdx++;
    });
  });
  html += `</table>`;

  // Plain text fallback (TSV) — paste vào nơi không support HTML.
  const tsvLines: string[] = [];
  if (title) tsvLines.push(title);
  if (source) tsvLines.push(`Quay source: ${source}`);
  if (info) tsvLines.push(info.replace(/\n/g, ' '));
  let flatIdx2 = 0;
  sections.forEach((section, secIdx) => {
    const secTitle = (sectionTitles[secIdx] || '').trim() || `SECTION ${secIdx + 1}`;
    tsvLines.push(secTitle);
    section.sentences.forEach((sent) => {
      const drive = sent.driveLink || '';
      const t = sentenceTexts[flatIdx2] || '';
      tsvLines.push([drive, sent.plainText, t].join('\t'));
      flatIdx2++;
    });
  });
  const tsv = tsvLines.join('\n');

  // Clipboard API giữ cùng hành vi khi chạy trong webview Tauri và frontend browser.
  const blobHtml = new Blob([html], { type: 'text/html' });
  const blobText = new Blob([tsv], { type: 'text/plain' });
  await navigator.clipboard.write([
    new ClipboardItem({ 'text/html': blobHtml, 'text/plain': blobText }),
  ]);
}
