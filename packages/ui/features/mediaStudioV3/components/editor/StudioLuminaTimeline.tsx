import { Timeline } from '@v3/timeline/components';
import { useTimelineStore } from '@v3/timeline/timeline-store';
import { StudioLuminaTimelineToolbar } from './StudioLuminaTimelineToolbar';

export function StudioLuminaTimeline() {
  const timelineChrome = useTimelineStore((state) => state.timelineChrome);

  return (
    <div className="studio-lumina-timeline flex h-full min-h-0 flex-col">
      {timelineChrome ? (
        <StudioLuminaTimelineToolbar
            zoomLevel={timelineChrome.zoomLevel}
            minZoom={timelineChrome.minZoom}
            setZoomLevel={timelineChrome.setZoomLevel}
        />
      ) : <div className="studio-lumina-timeline-toolbar"><strong>Timeline</strong></div>}
      <div className="min-h-0 flex-1 overflow-hidden">
        <Timeline />
      </div>
    </div>
  );
}
