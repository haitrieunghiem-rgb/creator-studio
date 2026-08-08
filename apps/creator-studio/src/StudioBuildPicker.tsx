import { Fragment, useEffect, useRef, useState } from 'react';
import { Trash2 } from '@ui/icons/lucide';
import './studioBuildPicker.css';
import type { CreatorProject } from './contracts';
import {
  deleteCreatorStudioBuild,
  listCreatorStudioBuilds,
  type StudioBuild,
} from './studioRevisions';

const BUILD_PICKER_MENU_CLEARANCE = 244;

function resolveMenuPlacement(trigger: DOMRect): 'top' | 'bottom' {
  const roomBelow = window.innerHeight - trigger.bottom;
  return roomBelow < BUILD_PICKER_MENU_CLEARANCE && trigger.top > roomBelow ? 'top' : 'bottom';
}

export function StudioBuildPicker({
  projects,
  busy = false,
  onOpen,
}: {
  projects: CreatorProject[];
  busy?: boolean;
  onOpen: (build: StudioBuild) => void | Promise<void>;
}) {
  const [builds, setBuilds] = useState<StudioBuild[]>([]);
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<'top' | 'bottom'>('bottom');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<StudioBuild | null>(null);
  const [deleting, setDeleting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const restoreDeleteFocusRef = useRef(false);
  const projectKey = projects.map((project) => project.id).join(':');

  const reload = async () => {
    setLoading(true);
    setError('');
    try {
      setBuilds(await listCreatorStudioBuilds(projects));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, [projectKey]);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnPointerDown = (event: MouseEvent) => {
      if (deleting) return;
      if (!rootRef.current?.contains(event.target as Node)) {
        setPendingDelete(null);
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (deleting) return;
      if (pendingDelete) {
        restoreDeleteFocusRef.current = true;
        setPendingDelete(null);
        return;
      }
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('mousedown', closeOnPointerDown);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnPointerDown);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [deleting, open, pendingDelete]);

  useEffect(() => {
    if (!open) return undefined;
    const reposition = () => {
      const trigger = triggerRef.current?.getBoundingClientRect();
      if (trigger) setPlacement(resolveMenuPlacement(trigger));
    };
    window.addEventListener('resize', reposition);
    return () => window.removeEventListener('resize', reposition);
  }, [open]);

  useEffect(() => {
    if (pendingDelete) {
      cancelDeleteRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!restoreDeleteFocusRef.current) return;
    restoreDeleteFocusRef.current = false;
    deleteTriggerRef.current?.focus({ preventScroll: true });
  }, [pendingDelete]);

  const deleteBuild = async (build: StudioBuild) => {
    setError('');
    setDeleting(true);
    try {
      await deleteCreatorStudioBuild(build.id);
      setPendingDelete(null);
      await reload();
      setOpen(false);
      window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    } catch (reason) {
      setError(`Không xóa được bản dựng: ${reason instanceof Error ? reason.message : String(reason)}`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="studio-build-picker" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="studio-build-picker__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy || loading || deleting}
        onClick={() => {
          if (open) setPendingDelete(null);
          if (!open) {
            const trigger = triggerRef.current?.getBoundingClientRect();
            if (trigger) {
              setPlacement(resolveMenuPlacement(trigger));
            }
          }
          setOpen((current) => !current);
        }}
      >
        <span>{loading ? 'Đang đọc bản dựng…' : 'Chọn bản dựng'}</span>
        {!loading ? <small>{builds.length}</small> : null}
      </button>
      {open ? (
        <div
          className="studio-build-picker__menu"
          role="menu"
          aria-label="Danh sách bản dựng"
          data-placement={placement}
        >
          {builds.length ? builds.map((build) => (
            <Fragment key={build.id}>
              <div className="studio-build-picker__item">
                <button
                  type="button"
                  role="menuitem"
                  className="studio-build-picker__open"
                  disabled={deleting}
                  onClick={() => void onOpen(build)}
                >
                  <strong>{build.name || build.creatorProjectName}</strong>
                  <span>{build.creatorProjectName} · {build.updatedAt.toLocaleString('vi-VN')}</span>
                </button>
                <button
                  type="button"
                  className="studio-build-picker__delete"
                  aria-label={`Xóa bản dựng ${build.name || build.creatorProjectName}`}
                  title="Xóa bản dựng"
                  disabled={deleting}
                  onClick={(event) => {
                    deleteTriggerRef.current = event.currentTarget;
                    setError('');
                    setPendingDelete(build);
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {pendingDelete?.id === build.id ? (
                <div
                  className="studio-build-picker__confirm"
                  role="group"
                  aria-label="Xác nhận xóa bản dựng"
                  aria-busy={deleting}
                >
                  <div>
                    <strong>Xóa “{build.name || build.creatorProjectName}”?</strong>
                    <span>Thao tác này không thể hoàn tác.</span>
                  </div>
                  <div className="studio-build-picker__confirm-actions">
                    <button
                      ref={cancelDeleteRef}
                      type="button"
                      disabled={deleting}
                      onClick={() => {
                        restoreDeleteFocusRef.current = true;
                        setPendingDelete(null);
                      }}
                    >
                      Giữ lại
                    </button>
                    <button type="button" disabled={deleting} onClick={() => void deleteBuild(build)}>
                      {deleting ? 'Đang xóa…' : 'Xóa ngay'}
                    </button>
                  </div>
                </div>
              ) : null}
            </Fragment>
          )) : (
            <div className="studio-build-picker__empty">Chưa có bản dựng</div>
          )}
          {error ? <div className="studio-build-picker__error" role="alert">{error}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
