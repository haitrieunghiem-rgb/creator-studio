import { lazy, Suspense } from 'react';
import type { CollageSeedImage } from '@ui/features/overlayPanels/panels/libraryRedesign/collage/types';

const LazyCollageEditor = lazy(async () => {
  const module = await import('@ui/features/overlayPanels/panels/libraryRedesign/collage/CollageEditor');
  return { default: module.CollageEditor };
});

export function CreatorLibraryCollageHost(props: {
  seeds: CollageSeedImage[];
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Suspense fallback={<div className="creator-workspace-loading" role="status">Đang mở trình ghép ảnh…</div>}>
      <LazyCollageEditor {...props} toolbarPlacement="inline" />
    </Suspense>
  );
}
