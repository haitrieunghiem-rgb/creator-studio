import type { TProject } from '@v3/project/types';
import { scalarChannel } from '@v3/services/shared/edlHelpers';
import { mediaTimeToSeconds } from '@v3/wasm';
export { buildProductionCaption, buildProductionCaptions } from './productionCaptions';

export type ProductionRecipe = {
  captionStyle: 'none' | 'clean' | 'bold' | 'minimal';
  captionPosition: 'top-center' | 'center' | 'bottom-center';
  captionAnimation: 'none' | 'fade' | 'pop' | 'slide-up';
  visualFit: 'full-frame' | 'letterbox';
  transitionStyle: 'cut' | 'fade-to-black';
  motionStyle: 'static' | 'subtle-push';
};

export const DEFAULT_PRODUCTION_RECIPE: ProductionRecipe = {
  captionStyle: 'clean',
  captionPosition: 'bottom-center',
  captionAnimation: 'fade',
  visualFit: 'full-frame',
  transitionStyle: 'cut',
  motionStyle: 'static',
};

function withoutAnimationKeys(
  animations: NonNullable<TProject['scenes'][number]['tracks']['main']['elements'][number]['animations']>,
  keys: string[],
) {
  const next = { ...animations };
  for (const key of keys) delete next[key];
  return next;
}

export function applyProductionRecipeToProject(
  project: TProject,
  recipe: ProductionRecipe,
): TProject {
  return {
    ...project,
    scenes: project.scenes.map((scene) => ({
      ...scene,
      tracks: {
        ...scene.tracks,
        main: {
          ...scene.tracks.main,
          elements: scene.tracks.main.elements.map((element) => {
            const removed = [
              'transform.scaleX',
              'transform.scaleY',
              ...(recipe.transitionStyle === 'cut' ? ['opacity'] : []),
            ];
            const animations = withoutAnimationKeys(element.animations ?? {}, removed);
            if (recipe.motionStyle === 'subtle-push') {
              const durationSec = mediaTimeToSeconds({ time: element.duration });
              const scale = scalarChannel([
                { tSec: 0, value: 1 },
                { tSec: durationSec, value: 1.04 },
              ]);
              animations['transform.scaleX'] = scale;
              animations['transform.scaleY'] = scale;
            }
            return {
              ...element,
              params: {
                ...element.params,
                'media.fit': recipe.visualFit === 'full-frame' ? 'cover' : 'contain',
              },
              ...(Object.keys(animations).length > 0 ? { animations } : { animations: undefined }),
            };
          }),
        },
      },
    })),
  };
}
