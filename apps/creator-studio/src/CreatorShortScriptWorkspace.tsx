import React from 'react';
import type { CreatorShortDocument, MediaAsset } from './contracts';
import { CreatorShortSourcePicker } from './CreatorShortSourcePicker';
import './creatorShortScriptWorkspace.css';

export type CreatorScriptMode = 'long' | 'short';

export function CreatorScriptModeTabs({
  mode,
  onChange,
}: {
  mode: CreatorScriptMode;
  onChange: (mode: CreatorScriptMode) => void;
}) {
  return (
    <div className="creator-script-mode-tabs" role="tablist" aria-label="Loại kịch bản">
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'long'}
        onClick={() => onChange('long')}
      >
        Video dài
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'short'}
        onClick={() => onChange('short')}
      >
        Short
      </button>
    </div>
  );
}

export function CreatorShortScriptWorkspace({
  short,
  videoAssets,
  busy,
  saved,
  onChangeSourceAssetIds,
  onChooseLibraryFolder,
  onChangeShort,
  onOpenAi,
}: {
  short: CreatorShortDocument;
  videoAssets: MediaAsset[];
  busy: boolean;
  saved: boolean;
  onChangeSourceAssetIds: (assetIds: string[]) => void;
  onChooseLibraryFolder: () => void | Promise<void>;
  onChangeShort: (patch: Partial<CreatorShortDocument>) => void;
  onOpenAi: () => void;
}) {
  return (
    <section className="creator-short-script" aria-label="Soạn kịch bản Short">
      <header className="creator-short-script__header">
        <div>
          <h1>Short độc lập</h1>
          <p>Không dùng kịch bản hoặc source theo từng phần của Video dài.</p>
        </div>
        <div className="creator-short-script__source">
          <CreatorShortSourcePicker
            assets={videoAssets}
            selectedAssetIds={short.sourceAssetIds}
            disabled={busy}
            onChange={onChangeSourceAssetIds}
          />
          <button type="button" onClick={() => void onChooseLibraryFolder()} disabled={busy}>
            Chọn folder nguồn
          </button>
        </div>
      </header>

      <div className="creator-short-script__body">
        <article>
          <header>
            <div>
              <span>Kịch bản riêng</span>
              <h2>Mở đầu → Nội dung chính</h2>
            </div>
            <small>{saved ? 'Đã lưu' : 'Đang lưu…'}</small>
          </header>

          <label className="creator-short-script__step">
            <span><b>01</b> Mở đầu</span>
            <small>Tối đa hai dòng hook mở video.</small>
            <textarea
              aria-label="Mở đầu Short"
              rows={3}
              value={short.opening}
              disabled={busy}
              placeholder={'Dòng hook 1\nDòng hook 2'}
              onChange={(event) => {
                const opening = event.target.value.replace(/\r\n?/g, '\n').split('\n').slice(0, 2).join('\n');
                onChangeShort({ opening });
              }}
            />
          </label>

          <label className="creator-short-script__step creator-short-script__step--body">
            <span><b>02</b> Nội dung chính</span>
            <small>Viết phần triển khai, cao trào và lời kết.</small>
            <textarea
              aria-label="Nội dung chính của Short"
              rows={8}
              value={short.afterIntro}
              disabled={busy}
              placeholder="Nội dung chính, cao trào và CTA…"
              onChange={(event) => onChangeShort({ afterIntro: event.target.value })}
            />
          </label>

          <footer>
            <button
              type="button"
              onClick={onOpenAi}
              disabled={busy}
            >
              AI: 5 phương án
            </button>
            <span>Short dùng bộ source riêng, không thay đổi source của Video dài.</span>
          </footer>
        </article>
      </div>
    </section>
  );
}
