import './creatorShortSourcePicker.css';

interface ShortSourceCandidate {
  id: string;
  name: string;
}

export function CreatorShortSourcePicker({
  assets,
  selectedAssetIds,
  disabled,
  emptyText = 'Folder Source chưa có video',
  onChange,
}: {
  assets: readonly ShortSourceCandidate[];
  selectedAssetIds: readonly string[];
  disabled: boolean;
  emptyText?: string;
  onChange: (assetIds: string[]) => void;
}) {
  const selected = new Set(selectedAssetIds);
  const visibleSelectedCount = assets.filter(({ id }) => selected.has(id)).length;

  return (
    <fieldset
      className="creator-short-source-picker"
      aria-label="Video nguồn cho Short"
      disabled={disabled}
    >
      <legend>Video nguồn cho Short</legend>
      <span>{visibleSelectedCount} đã chọn</span>
      {assets.length > 0 ? (
        <div className="creator-short-source-picker__list">
          {assets.map((asset) => (
            <label key={asset.id} className={selected.has(asset.id) ? 'is-selected' : ''}>
              <input
                type="checkbox"
                value={asset.id}
                checked={selected.has(asset.id)}
                onChange={(event) => {
                  const next = event.currentTarget.checked
                    ? [...selectedAssetIds.filter((id) => id !== asset.id), asset.id]
                    : selectedAssetIds.filter((id) => id !== asset.id);
                  onChange(next);
                }}
              />
              <span title={asset.name}>{asset.name}</span>
            </label>
          ))}
        </div>
      ) : <p>{emptyText}</p>}
    </fieldset>
  );
}
