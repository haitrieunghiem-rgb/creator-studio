import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { useTranslation } from 'react-i18next';
import { ContextMenu, useContextMenu } from '@ui/components/contextMenu';
import KeywordCaptionModal from './KeywordCaptionModal';
import { normalizeNarrationHtml, plainFromHtml, plainTextToNarrationHtml } from '../scriptStudio/sceneModel';
import { normalizeScriptHtml } from '../scriptView/parseBody';

export interface ScriptParagraphEditorHandle {
  /** Wrap currently saved range bằng <a class="kg-drive-link" href="..."> + emit onChange. */
  wrapSelectionWithLink: (href: string) => void;
  /**
   * Append thêm các Drive link sau vị trí caret hiện tại, mỗi link cách nhau bằng " · ".
   * Dùng cho multi-file upload: link đầu wrap selection (qua `wrapSelectionWithLink`),
   * các link sau gọi method này để chèn nối tiếp với label = filename.
   */
  appendLinksAfterCaret: (items: Array<{ href: string; label: string }>) => void;
  /**
   * offsetTop của mỗi section trong editor — dùng để align tiêu đề bên trái với từng đoạn.
   * Mỗi `<div>` con = 1 section. Nếu có text node trực tiếp ở đầu (chưa Enter lần nào) → section 0 = padding-top.
   */
  getSectionOffsets: () => number[];
  /** Cuộn editor tới đầu section (index theo parseBodyHtml / getSectionOffsets). */
  scrollToSection: (index: number) => void;
  /** Tổng chiều cao content (editor.scrollHeight) — để col 1 set min-height matching. */
  getContentHeight: () => number;
  /** Element root (để parent gắn ResizeObserver). */
  getElement: () => HTMLDivElement | null;
  /** Text user đang bôi đen (nếu có) — dùng Soạn short ưu tiên đoạn chọn. */
  getPlainSelection: () => string;
}

interface Props {
  value: string;
  onChange: (html: string) => void;
  /** @deprecated dùng onKeywordSave — giữ cho StudioRightPanel no-op */
  onContextMenuOnSelection?: (clientX: number, clientY: number, excerpt: string) => void;
  /** Bôi đen → Gắn keyword → lưu mark. */
  onKeywordSave?: (anchorText: string, displayText: string) => void;
  /** Bôi đen → Gán nguồn cho đoạn (parent mở picker với anchorText). */
  onAssignSourceToSegment?: (anchorText: string) => void;
  isDarkMode: boolean;
  placeholder?: string;
  /** Editor cuộn → emit scrollTop (đồng bộ vị trí section titles bên trái). */
  onScroll?: (scrollTop: number) => void;
  /**
   * `redesign` = full width, scrollbar ẩn, padding tối thiểu.
   * `scene` = narration 1 phần trong Script Studio Topaz (class `.narration`,
   *           auto-grow theo nội dung, không scroll riêng, style do scriptStudio.css).
   */
  variant?: 'legacy' | 'redesign' | 'scene';
  /** Báo parent khi editor này được focus (Studio cần biết scene nào đang active để nối Drive/upload). */
  onFocusEditor?: () => void;
}

const SANITIZE_CONFIG = {
  ALLOWED_TAGS: ['div', 'br', 'a', 'span'],
  ALLOWED_ATTR: ['class', 'href', 'data-drive-id', 'target', 'rel'],
};

/**
 * Contenteditable editor cho Kịch bản. User gõ paragraph, Enter = section break.
 * Right-click khi có selection → trigger context menu callback (renderer parent
 * decide menu UI). Drive links được nhúng dạng <a class="kg-drive-link">.
 *
 * Pattern theo RichTextEditor.tsx (contentEditable + DOMPurify) nhưng minimal —
 * không có toolbar bold/italic/color.
 */
const ScriptParagraphEditor = forwardRef<ScriptParagraphEditorHandle, Props>(function ScriptParagraphEditor(
  {
    value, onChange, onContextMenuOnSelection, onKeywordSave, onAssignSourceToSegment,
    isDarkMode, placeholder, onScroll, variant = 'legacy', onFocusEditor,
  },
  ref,
) {
  const isRedesign = variant === 'redesign';
  const isScene = variant === 'scene';
  const editorRef = useRef<HTMLDivElement | null>(null);
  // Lưu selection range tại thời điểm right-click — vì selection sẽ mất khi context menu mở.
  const savedRangeRef = useRef<Range | null>(null);
  /** Giữ excerpt trước contextmenu — right-click mousedown có thể làm collapse selection. */
  const pendingContextExcerptRef = useRef('');
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const { t } = useTranslation();
  const editMenu = useContextMenu();
  const [kwPrompt, setKwPrompt] = useState<{ anchor: string } | null>(null);

  // Sync external value vào editor. Scene = 1 phần → normalizeNarrationHtml (không bọc multi-div).
  // Legacy/redesign = bodyHtml nhiều section → normalizeScriptHtml.
  useEffect(() => {
    if (!editorRef.current) return;
    if (document.activeElement === editorRef.current) return;
    const sanitized = DOMPurify.sanitize(value || '', SANITIZE_CONFIG);
    let normalized = isScene ? normalizeNarrationHtml(sanitized) : normalizeScriptHtml(sanitized);
    if (isScene && normalized && !/<(?:div|br|a|span)\b/i.test(normalized)) {
      const plain = plainFromHtml(normalized) || normalized;
      normalized = plainTextToNarrationHtml(plain);
    }
    if (editorRef.current.innerHTML !== normalized) {
      editorRef.current.innerHTML = normalized;
      if (normalized && normalized !== sanitized) {
        onChangeRef.current(normalized);
      }
    }
  }, [value, isScene]);

  const emit = useCallback(() => {
    if (!editorRef.current) return;
    onChangeRef.current(editorRef.current.innerHTML);
  }, []);

  const emitDeferred = useCallback(() => {
    setTimeout(() => emit(), 0);
  }, [emit]);

  // Paste handler — strip rich format, insert plain text với line breaks → emit normalized.
  // Mỗi `\n` trong clipboard → 1 `<div>` section (browser tự handle khi insert via insertHTML).
  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain') || '';
    if (!text) return;
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return;
    const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (lines.length === 1) {
      document.execCommand('insertText', false, lines[0]);
    } else {
      const html = lines.map((l) => `<div>${escape(l)}</div>`).join('');
      document.execCommand('insertHTML', false, html);
    }
    // Sau khi insert, trigger emit để state đồng bộ + parseBodyHtml chạy lại.
    requestAnimationFrame(emit);
  };

  const captureContextExcerpt = () => {
    const editor = editorRef.current;
    const sel = window.getSelection();
    if (!editor || !sel || sel.isCollapsed || sel.rangeCount === 0) return '';
    try {
      const range = sel.getRangeAt(0);
      if (!editor.contains(range.commonAncestorContainer)) return '';
      return String(sel.toString() || '').replace(/\s+/g, ' ').trim();
    } catch {
      return '';
    }
  };

  const runEditCommand = useCallback((cmd: string) => {
    editorRef.current?.focus({ preventScroll: true });
    try { document.execCommand(cmd, false); } catch { /* ignore */ }
    emit();
  }, [emit]);

  const openKeywordDialog = useCallback((anchor: string) => {
    if (onKeywordSave) {
      setKwPrompt({ anchor });
      return;
    }
    onContextMenuOnSelection?.(0, 0, anchor);
  }, [onKeywordSave, onContextMenuOnSelection]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const excerpt = pendingContextExcerptRef.current || captureContextExcerpt();
    pendingContextExcerptRef.current = '';
    const { clientX: x, clientY: y } = e;

    if (excerpt) {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
        try { savedRangeRef.current = sel.getRangeAt(0).cloneRange(); } catch { /* ignore */ }
      }
    }

    // Defer 1 frame để webview không nuốt UI ngay sau contextmenu.
    window.requestAnimationFrame(() => {
      if (excerpt) {
        editMenu.open(x, y, [
          {
            label: t('communityScript.editorMenu.keyword'),
            icon: 'Bookmark',
            iconTone: 'accent',
            onClick: () => { window.setTimeout(() => openKeywordDialog(excerpt), 0); },
          },
          ...(onAssignSourceToSegment ? [{
            label: t('communityScript.editorMenu.assignSource'),
            icon: 'Link' as const,
            iconTone: 'info' as const,
            onClick: () => { window.setTimeout(() => onAssignSourceToSegment(excerpt), 0); },
          }] : []),
          { separator: true },
          { label: t('communityScript.editorMenu.cut'), icon: 'Scissors', iconTone: 'warning', onClick: () => runEditCommand('cut') },
          { label: t('communityScript.editorMenu.copy'), icon: 'Copy', iconTone: 'info', onClick: () => runEditCommand('copy') },
          { label: t('communityScript.editorMenu.paste'), icon: 'ClipboardList', iconTone: 'success', onClick: () => runEditCommand('paste') },
          { label: t('communityScript.editorMenu.delete'), icon: 'Trash2', iconTone: 'danger', onClick: () => runEditCommand('delete') },
        ]);
        return;
      }
      editMenu.open(x, y, [
        { label: t('communityScript.editorMenu.paste'), icon: 'ClipboardList', iconTone: 'success', onClick: () => runEditCommand('paste') },
        { label: t('communityScript.editorMenu.selectAll'), icon: 'ListChecks', iconTone: 'accent', onClick: () => runEditCommand('selectAll') },
      ]);
    });
  };

  const computeSectionOffsets = useCallback((): number[] => {
    const editor = editorRef.current;
    if (!editor) return [];
    const editorRect = editor.getBoundingClientRect();
    const scrollTop = editor.scrollTop;
    const editorPaddingTop = parseFloat(getComputedStyle(editor).paddingTop || '0');
    const offsets: number[] = [];
    let buffered: Node[] = [];

    const measureNodeTop = (node: Node): number => {
      if (node.nodeType === Node.TEXT_NODE) {
        const range = document.createRange();
        try {
          range.selectNodeContents(node);
          const rect = range.getBoundingClientRect();
          return rect.top - editorRect.top + scrollTop;
        } catch {
          return editorPaddingTop;
        }
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        const rect = (node as HTMLElement).getBoundingClientRect();
        return rect.top - editorRect.top + scrollTop;
      }
      return editorPaddingTop;
    };

    const flushBuffered = () => {
      if (buffered.length === 0) return;
      const text = buffered.map((n) => n.textContent || '').join('').trim();
      if (text) {
        const firstWithText = buffered.find((n) => (n.textContent || '').trim());
        offsets.push(firstWithText ? measureNodeTop(firstWithText) : editorPaddingTop);
      }
      buffered = [];
    };

    for (const child of Array.from(editor.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        if (el.tagName === 'BR') {
          flushBuffered();
          continue;
        }
        if (el.tagName === 'DIV') {
          flushBuffered();
          offsets.push(el.getBoundingClientRect().top - editorRect.top + scrollTop);
          continue;
        }
      }
      buffered.push(child);
    }
    flushBuffered();

    return offsets;
  }, []);

  useImperativeHandle(ref, () => ({
    wrapSelectionWithLink: (href: string) => {
      const range = savedRangeRef.current;
      const editor = editorRef.current;
      if (!range || !editor) return;
      // Restore selection rồi tạo <a> wrap.
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);

      const a = document.createElement('a');
      a.className = 'kg-drive-link';
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      try {
        // surroundContents fail nếu range cross block boundaries → fallback extract+insert.
        const contents = range.extractContents();
        a.appendChild(contents);
        range.insertNode(a);
      } catch {
        const text = range.toString();
        a.textContent = text;
        range.deleteContents();
        range.insertNode(a);
      }
      // Place caret after the inserted link.
      const after = document.createRange();
      after.setStartAfter(a);
      after.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(after);
      savedRangeRef.current = null;
      emit();
    },
    appendLinksAfterCaret: (items) => {
      const editor = editorRef.current;
      if (!editor || !items || items.length === 0) return;
      const sel = window.getSelection();
      let range: Range | null = null;
      if (sel && sel.rangeCount > 0) {
        const r = sel.getRangeAt(0);
        // Đảm bảo range thuộc editor — nếu không (focus mất) → fallback append cuối editor.
        if (editor.contains(r.commonAncestorContainer)) {
          range = r.cloneRange();
        }
      }
      if (!range) {
        range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(false); // end of editor
      }
      // Build fragment: " · <a>label1</a> · <a>label2</a>..."
      const frag = document.createDocumentFragment();
      for (const item of items) {
        if (!item?.href) continue;
        frag.appendChild(document.createTextNode(' · '));
        const a = document.createElement('a');
        a.className = 'kg-drive-link';
        a.href = item.href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = item.label || item.href;
        frag.appendChild(a);
      }
      const lastChild = frag.lastChild;
      range.collapse(false);
      range.insertNode(frag);
      // Caret sau link cuối cùng vừa chèn.
      if (lastChild) {
        const after = document.createRange();
        after.setStartAfter(lastChild);
        after.collapse(true);
        sel?.removeAllRanges();
        sel?.addRange(after);
      }
      emit();
    },
    getSectionOffsets: computeSectionOffsets,
    scrollToSection: (index: number) => {
      const editor = editorRef.current;
      if (!editor || index < 0) return;
      const top = computeSectionOffsets()[index];
      if (typeof top !== 'number') return;
      editor.scrollTo({ top: Math.max(0, top - 12), behavior: 'smooth' });
      editor.focus({ preventScroll: true });
    },
    getContentHeight: () => editorRef.current?.scrollHeight ?? 0,
    getElement: () => editorRef.current,
    getPlainSelection: () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return '';
      const editor = editorRef.current;
      if (!editor) return '';
      try {
        const range = sel.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) return '';
        return String(sel.toString() || '').replace(/\s+/g, ' ').trim();
      } catch {
        return '';
      }
    },
  }), [emit, computeSectionOffsets]);

  return (
    <>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        onKeyUp={(e) => {
          if (e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Delete') emitDeferred();
        }}
        onPaste={handlePaste}
        onMouseDownCapture={(e) => {
          if (e.button !== 2) return;
          const excerpt = captureContextExcerpt();
          if (excerpt) pendingContextExcerptRef.current = excerpt;
        }}
        onContextMenu={handleContextMenu}
        onFocus={onFocusEditor}
        onScroll={(e) => onScroll?.((e.currentTarget as HTMLDivElement).scrollTop)}
        data-placeholder={placeholder}
        className={
          isScene
            ? 'narration kg-script-editor outline-none w-full max-w-none'
            : `kg-script-editor outline-none w-full max-w-none ${
                isRedesign
                  ? 'kg-no-scrollbar flex-1 min-h-0 overflow-y-auto px-3 py-4 text-kb-sm leading-relaxed'
                  : 'h-full overflow-y-auto px-4 py-3 text-kb-md leading-7'
              } text-[var(--kb-text)] [&_a.kg-drive-link]:text-[var(--kb-accent)] [&_a.kg-drive-link]:underline [&_a.kg-drive-link]:cursor-pointer [&_div]:min-h-[28px] [&_div]:w-full`
        }
        style={isRedesign || isScene ? undefined : { minHeight: '300px' }}
      />
      <ContextMenu state={editMenu.state} onClose={editMenu.close} />
      {kwPrompt && onKeywordSave ? (
        <KeywordCaptionModal
          open
          isDarkMode={isDarkMode}
          anchorText={kwPrompt.anchor}
          onSave={(display) => onKeywordSave(kwPrompt.anchor, display)}
          onClose={() => setKwPrompt(null)}
        />
      ) : null}
    </>
  );
});

export default ScriptParagraphEditor;
