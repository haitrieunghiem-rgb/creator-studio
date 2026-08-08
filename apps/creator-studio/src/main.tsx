import React from 'react';
import ReactDOM from 'react-dom/client';

if (import.meta.env.MODE === 'wdio') {
  const { installE2eInvokeMocks } = await import('./e2eInvokeMocks');
  document.addEventListener('creator-e2e-install-mocks', installE2eInvokeMocks, { once: true });
}

const windowKind = new URLSearchParams(window.location.search).get('window');
const viewerWindow = windowKind === 'viewer';
document.documentElement.classList.add('creator-browser-root', 'kb-theme-surface');
document.documentElement.dataset.theme = 'dark';

let app: React.ReactNode;
if (viewerWindow) {
  const { CreatorFileViewerApp } = await import('./creatorViewerEntry');
  app = <CreatorFileViewerApp />;
} else {
  const { claimCreatorOpenIntents } = await import('./creatorOpenIntent');
  const initialIntents = await claimCreatorOpenIntents().catch((reason) => {
    console.warn('[CreatorStudio] bootstrap open intent unavailable:', reason);
    return [];
  });
  const { CreatorStudioApp } = await import('./creatorStudioEntry');
  app = <CreatorStudioApp launch={{ intents: initialIntents }} />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {app}
  </React.StrictMode>,
);
