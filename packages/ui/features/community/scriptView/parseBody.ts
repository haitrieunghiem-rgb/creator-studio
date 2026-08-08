// Parse HTML từ contenteditable của ScriptParagraphEditor → cấu trúc sections/sentences.
//
// HTML từ contenteditable thường có dạng:
//   "First section text. More text.<div>Second section</div><div>Third section</div>"
// Browser tự wrap mỗi line break (Enter) thành `<div>` hoặc `<br>`. Section đầu tiên
// có thể là text node trực tiếp. Drive links nhúng dạng <a class="kg-drive-link" href="...">.

export interface ParsedSentence {
  plainText: string;
  driveLink?: string;
}

export interface ParsedSection {
  plainText: string;
  sentences: ParsedSentence[];
}

const SENTENCE_SPLIT = /(?<=[.!?])\s+/;

/** Strip HTML tags + decode entities, trả về plain text. Giữ link href ở map riêng. */
function extractTextWithLinks(node: Node): { text: string; links: Array<{ start: number; end: number; href: string }> } {
  const links: Array<{ start: number; end: number; href: string }> = [];
  let text = '';

  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      text += n.textContent || '';
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const el = n as HTMLElement;
    if (el.tagName === 'BR') {
      text += '\n';
      return;
    }
    if (el.tagName === 'A') {
      const start = text.length;
      for (const child of Array.from(el.childNodes)) walk(child);
      const end = text.length;
      const href = el.getAttribute('href') || '';
      if (href) links.push({ start, end, href });
      return;
    }
    for (const child of Array.from(el.childNodes)) walk(child);
  };

  walk(node);
  return { text, links };
}

/** Split a section's text+links into sentences, attaching the first link that overlaps each sentence. */
function splitSectionIntoSentences(text: string, links: Array<{ start: number; end: number; href: string }>): ParsedSentence[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  // Re-find offsets after trim by aligning to original text. Simpler: split, then walk.
  const parts: ParsedSentence[] = [];
  let cursor = 0;
  const sentencesRaw = trimmed.split(SENTENCE_SPLIT);
  // Find where each sentence starts in original `text` (account for leading whitespace).
  // Strategy: use indexOf walking forward.
  let searchFrom = 0;
  for (const raw of sentencesRaw) {
    const sentenceText = raw.trim();
    if (!sentenceText) continue;
    const idx = text.indexOf(sentenceText, searchFrom);
    if (idx < 0) {
      parts.push({ plainText: sentenceText });
      continue;
    }
    const start = idx;
    const end = idx + sentenceText.length;
    searchFrom = end;
    // Find first link overlapping [start, end].
    const overlap = links.find(l => l.start < end && l.end > start);
    parts.push({
      plainText: sentenceText,
      driveLink: overlap?.href,
    });
    cursor = end;
  }
  return parts;
}

/**
 * Parse contenteditable HTML thành mảng sections.
 * Mỗi section = 1 paragraph (chia bởi <div> hoặc <br>).
 * Mỗi sentence trong section chia bởi `.!?` + whitespace.
 */
export function parseBodyHtml(html: string): ParsedSection[] {
  if (typeof document === 'undefined') return [];
  const container = document.createElement('div');
  container.innerHTML = html || '';

  // Browser contenteditable sinh structure: text → <div> → <div> → ...
  // Ta walk children, mỗi <div> = 1 section. Text node trực tiếp ở đầu = section đầu.
  // <br> trong text = soft break, KHÔNG tách section (chỉ <div>/Enter mới tách).
  const sections: ParsedSection[] = [];
  let currentBuffer: Node[] = [];

  const pushSection = (
    text: string,
    links: Array<{ start: number; end: number; href: string }>,
    options?: { allowEmpty?: boolean },
  ) => {
    const cleaned = text.replace(/ /g, ' ').trim();
    if (!cleaned && !options?.allowEmpty) return;
    sections.push({
      plainText: cleaned,
      sentences: splitSectionIntoSentences(text, links),
    });
  };

  const flushBuffer = () => {
    if (!currentBuffer.length) return;
    const wrap = document.createElement('div');
    for (const n of currentBuffer) wrap.appendChild(n.cloneNode(true));
    const { text, links } = extractTextWithLinks(wrap);
    pushSection(text, links);
    currentBuffer = [];
  };

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName === 'BR') {
      flushBuffer();
      continue;
    }
    if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName === 'DIV') {
      // <div> mở section mới — flush buffer hiện tại trước.
      flushBuffer();
      const { text, links } = extractTextWithLinks(child);
      // Enter tạo <div><br></div> vẫn phải được tính là 1 section để cột tiêu đề hiển thị ngay.
      pushSection(text, links, { allowEmpty: true });
    } else {
      currentBuffer.push(child);
    }
  }
  flushBuffer();

  return sections;
}

/** Plain text từng section (1 Enter = 1 phần) — dùng Auto Edit Run Full, không gộp HOOK. */
export function sectionTextsFromBodyHtml(html: string): string[] {
  return parseBodyHtml(html).map((s) => s.plainText.trim());
}

/** Đếm tổng số sentence flatten qua tất cả sections — dùng để index sentenceTexts AI. */
export function countSentences(sections: ParsedSection[]): number {
  return sections.reduce((sum, s) => sum + s.sentences.length, 0);
}

/**
 * Normalize HTML từ bất kỳ structure (text, <br>, <p>, lồng nhau) thành dạng chuẩn:
 * `<div>section1</div><div>section2</div>...` — mỗi `<div>` con của root = 1 section.
 *
 * Lý do: bản cũ saved + paste từ Word/web có thể có `<br>` thay `<div>` hoặc inline text
 * không có separator. Sau normalize, mọi parse / offset đo nhất quán trên cùng structure.
 * Preserve `<a>` (drive links) + `<span>` inline.
 */
export function normalizeScriptHtml(html: string): string {
  if (typeof document === 'undefined') return html;
  if (!html || !html.trim()) return '';

  const root = document.createElement('div');
  root.innerHTML = html;

  const sectionInners: string[] = [];
  let currentSection = document.createElement('div');

  const flushSection = () => {
    const text = (currentSection.textContent || '').trim();
    if (text) sectionInners.push(currentSection.innerHTML);
    currentSection = document.createElement('div');
  };

  const processChildren = (parent: Node) => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        currentSection.appendChild(child.cloneNode(true));
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName;
        if (tag === 'DIV' || tag === 'P' || tag === 'ARTICLE' || tag === 'SECTION') {
          flushSection();
          const sectionCountBefore = sectionInners.length;
          processChildren(el);
          const text = (currentSection.textContent || '').trim();
          if (text || currentSection.innerHTML.trim()) {
            flushSection();
          } else if (sectionInners.length === sectionCountBefore) {
            sectionInners.push('<br>');
          }
        } else if (tag === 'BR') {
          flushSection();
        } else {
          currentSection.appendChild(el.cloneNode(true));
        }
      }
    }
  };

  processChildren(root);
  flushSection();

  if (sectionInners.length === 0) return '';
  return sectionInners.map(inner => `<div>${inner}</div>`).join('');
}
