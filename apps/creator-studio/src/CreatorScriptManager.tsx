import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { FileText, Plus } from '@ui/icons/lucide';
import {
  deriveScriptCard,
  selectScriptCards,
  type ScriptCard,
  type ScriptSortKey,
  type SortDir,
} from '@ui/features/community/components/scriptListModel';
import { TableView } from '@ui/features/community/components/ScriptListViews';
import type { RowActionHandlers } from '@ui/features/community/components/scriptListBits';
import { creatorScriptDocumentToScenes, ensureCreatorScriptDocument } from './creatorScriptDocument';
import '@ui/features/community/components/scriptListDesign.css';
import './creatorScriptManager.css';
import type { CreatorProject } from './contracts';

const STATUS_LABELS = { done: 'Có nội dung', draft: 'Trống' };

interface ProjectSummary {
  project: CreatorProject;
  card: ScriptCard;
  hasContent: boolean;
}

function projectSummary(project: CreatorProject): ProjectSummary {
  const scenes = creatorScriptDocumentToScenes(ensureCreatorScriptDocument(project));
  const card = deriveScriptCard({
    id: project.id,
    title: project.name,
    scenes,
    updatedAt: project.updatedAtMs,
  });
  const hasContent = card.words > 0;
  return {
    project,
    hasContent,
    card: {
      ...card,
      preview: card.preview || project.brief,
      completed: hasContent,
    },
  };
}

export function CreatorScriptManager({
  projects,
  activeProjectId,
  busy,
  onOpen,
  onCreate,
  onDuplicate,
  onDelete,
}: {
  projects: CreatorProject[];
  activeProjectId?: string;
  busy: boolean;
  onOpen: (project: CreatorProject) => void | Promise<void>;
  onCreate: (title: string) => boolean | void | Promise<boolean | void>;
  onDuplicate: (project: CreatorProject) => void | Promise<void>;
  onDelete: (project: CreatorProject) => void | Promise<void>;
}) {
  const [sort, setSort] = useState<{ key: ScriptSortKey; dir: SortDir }>({ key: 'updated', dir: 'desc' });
  const [operationError, setOperationError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CreatorProject | null>(null);
  const [deleting, setDeleting] = useState(false);
  const duplicatePending = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const summaries = useMemo(() => projects.map(projectSummary), [projects]);
  const summaryById = useMemo(
    () => new Map(summaries.map((summary) => [summary.project.id, summary])),
    [summaries],
  );
  const visible = useMemo(() => selectScriptCards(summaries.map(({ card }) => card), {
    filter: 'all', query: '', sortKey: sort.key, sortDir: sort.dir,
  }), [sort, summaries]);

  const openProject = (id: string) => {
    const target = summaryById.get(id)?.project;
    if (target) void onOpen(target);
  };
  const duplicateProject = async (id: string) => {
    const target = summaryById.get(id)?.project;
    if (!target || busy || duplicatePending.current) return;
    duplicatePending.current = true;
    setOperationError('');
    try {
      await onDuplicate(target);
    } catch (reason) {
      setOperationError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      duplicatePending.current = false;
    }
  };
  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    const nextTitle = title.trim();
    if (!nextTitle || busy || creating) return;
    setCreating(true);
    setOperationError('');
    try {
      const created = await onCreate(nextTitle);
      if (created === false) {
        setOperationError('Chưa tạo được kịch bản. Hãy kiểm tra thông báo lỗi của ứng dụng.');
        return;
      }
      setCreateOpen(false);
      setTitle('');
    } catch (reason) {
      setOperationError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setCreating(false);
    }
  };
  const deleteProject = async () => {
    if (!pendingDelete || busy || deleting) return;
    setDeleting(true);
    setOperationError('');
    try {
      await onDelete(pendingDelete);
      setPendingDelete(null);
    } catch (reason) {
      setOperationError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setDeleting(false);
    }
  };
  useEffect(() => {
    if (!createOpen) return undefined;
    titleRef.current?.focus({ preventScroll: true });
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !creating) setCreateOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [createOpen, creating]);
  useEffect(() => {
    if (!pendingDelete) return undefined;
    cancelDeleteRef.current?.focus({ preventScroll: true });
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) setPendingDelete(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [deleting, pendingDelete]);
  const actionsFor = (id: string): RowActionHandlers => ({
    onDuplicate: () => { void duplicateProject(id); },
    onDelete: () => {
      const target = summaryById.get(id)?.project;
      if (target && !busy && !deleting) {
        setOperationError('');
        setPendingDelete(target);
      }
    },
  });
  const onSort = (key: ScriptSortKey) => {
    setSort((current) => current.key === key
      ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
      : { key, dir: 'asc' });
  };
  const viewProps = {
    items: visible,
    onOpen: openProject,
    actionsFor,
    isSelected: (id: string) => id === activeProjectId,
    statusLabels: STATUS_LABELS,
  };

  return (
    <main className="qlkb-root" data-theme="dark" data-testid="creator-script-manager">
      <div className="qlkb-bar creator-script-manager-bar">
        <div className="creator-script-manager-title">
          <strong>Kịch bản</strong>
          <span>{projects.length} mục</span>
        </div>
        <button type="button" className="qlkb-new" disabled={busy} onClick={() => {
          setOperationError('');
          setTitle('');
          setCreateOpen(true);
        }}>
          <Plus size={13} /> Thêm
        </button>
      </div>
      {operationError ? <div className="creator-error-banner" role="alert">{operationError}</div> : null}
      {createOpen ? (
        <div className="creator-script-create-scrim">
          <form
            className="creator-script-create-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Thêm kịch bản"
            aria-busy={creating}
            onSubmit={(event) => void createProject(event)}
          >
            <label htmlFor="creator-script-title">Tiêu đề kịch bản</label>
            <input
              ref={titleRef}
              id="creator-script-title"
              aria-label="Tiêu đề kịch bản mới"
              value={title}
              maxLength={512}
              disabled={creating}
              onChange={(event) => setTitle(event.target.value)}
            />
            <div className="creator-script-create-actions">
              <button type="button" disabled={creating} onClick={() => setCreateOpen(false)}>Hủy</button>
              <button type="submit" disabled={creating || !title.trim()}>
                {creating ? 'Đang tạo…' : 'OK'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
      {pendingDelete ? (
        <div className="creator-script-delete-scrim">
          <div
            className="creator-script-delete-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-label="Xác nhận xoá kịch bản"
            aria-busy={deleting}
          >
            <div className="creator-script-delete-confirm__icon"><FileText size={19} /></div>
            <div>
              <strong>Xoá “{pendingDelete.name}”?</strong>
              <p>Xoá kịch bản, giọng và bản dựng nội bộ. Media nguồn được giữ nguyên. Thao tác này không thể hoàn tác.</p>
            </div>
            <div className="creator-script-delete-confirm__actions">
              <button
                ref={cancelDeleteRef}
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
              >
                Giữ lại
              </button>
              <button type="button" disabled={deleting} onClick={() => void deleteProject()}>
                {deleting ? 'Đang xoá…' : 'Xoá kịch bản'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="qlkb-body qlkb-scl">
        {visible.length === 0 ? (
          <div className="qlkb-empty">
            <FileText size={42} style={{ opacity: 0.4 }} />
            <div className="t1">Chưa có kịch bản nào</div>
            <div className="t2">Bấm “Thêm” để đặt tiêu đề và bắt đầu viết.</div>
          </div>
        ) : (
          <TableView {...viewProps} sortKey={sort.key} sortDir={sort.dir} onSort={onSort} />
        )}
      </div>
    </main>
  );
}
