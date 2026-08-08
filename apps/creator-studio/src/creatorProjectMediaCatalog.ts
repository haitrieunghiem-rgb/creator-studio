import type { MediaAsset } from './contracts';

export function projectMediaCatalog(assets: MediaAsset[]): MediaAsset[] {
  return assets.filter((asset) => (
    asset.sizeBytes > 0
    && (asset.kind === 'video' || asset.kind === 'audio' || asset.kind === 'image')
  ));
}
