import { Loader2 as LoaderCircle, Play, Plus, Scissors } from '@ui/icons/lucide';
import type { CreatorProject } from './contracts';
import { StudioBuildPicker } from './StudioBuildPicker';
import type { StudioBuild } from './studioRevisions';
import './studioLanding.css';
import './studioLandingArt.css';

export function StudioLanding({
  project,
  projects,
  switchingBuild,
  creatingBuild,
  activityStatus,
  error,
  onOpenBuild,
  onCreateBuild,
}: {
  project: CreatorProject;
  projects: CreatorProject[];
  switchingBuild: boolean;
  creatingBuild: boolean;
  activityStatus: string;
  error: string;
  onOpenBuild: (build: StudioBuild) => void | Promise<void>;
  onCreateBuild: () => void;
}) {
  return (
    <div
      className="studio-landing studio-landing--start"
      data-studio-landing=""
      aria-labelledby="studio-landing-title"
    >
      <div className="studio-landing__copy">
        <div className="studio-landing__eyebrow">
          <span aria-hidden="true" />
          Không gian hậu kỳ
        </div>
        <div className="studio-landing__word">Studio</div>
        <h1 id="studio-landing-title">
          Dựng câu chuyện.
          <span>Giữ đúng nhịp.</span>
        </h1>
        <p className="studio-landing__lede">
          Mở một bản dựng đã có hoặc bắt đầu timeline mới cho dự án hiện tại.
        </p>
        <div className="studio-landing__project">
          <small>Đang làm</small>
          <strong>{project.name}</strong>
          <span>{project.outputSpec.aspectRatio}</span>
        </div>
        <div className="studio-landing__actions">
          <StudioBuildPicker
            projects={projects}
            busy={switchingBuild}
            onOpen={onOpenBuild}
          />
          <button
            type="button"
            className="studio-landing__new-project"
            data-new-project=""
            disabled={creatingBuild}
            onClick={onCreateBuild}
          >
            {creatingBuild ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />}
            {creatingBuild ? 'Đang tạo…' : 'Bản dựng mới'}
          </button>
        </div>
        {activityStatus ? (
          <div className="studio-landing__progress" role="status" data-running="true">
            <i aria-hidden="true" /><span>{activityStatus}</span>
          </div>
        ) : null}
        {error ? <div className="studio-build-picker__error" role="alert">{error}</div> : null}
      </div>

      <div className="studio-landing__art" data-studio-landing-art="" aria-hidden="true">
        <div className="studio-landing__art-backdrop" />
        <div className="studio-landing__canvas">
          <div className="studio-landing__canvas-head">
            <span>SEQUENCE 01</span>
            <span>00:18:24</span>
          </div>
          <div className="studio-landing__preview">
            <span className="studio-landing__sun" />
            <span className="studio-landing__horizon" />
            <span className="studio-landing__subject" />
            <span className="studio-landing__focus is-horizontal" />
            <span className="studio-landing__focus is-vertical" />
            <span className="studio-landing__play"><Play size={18} fill="currentColor" /></span>
            <small>{project.outputSpec.aspectRatio}</small>
          </div>
          <div className="studio-landing__timeline">
            <div className="studio-landing__timeline-head">
              <span><Scissors size={12} /> CUT 03</span>
              <span>24 FPS</span>
            </div>
            <div className="studio-landing__ruler"><i /><i /><i /><i /><i /></div>
            <div className="studio-landing__track">
              <b>V1</b><span className="is-blue" /><span className="is-long" />
            </div>
            <div className="studio-landing__track">
              <b>A1</b><span className="is-audio" /><span className="is-audio is-short" />
            </div>
            <i className="studio-landing__playhead" />
          </div>
        </div>
      </div>
    </div>
  );
}
