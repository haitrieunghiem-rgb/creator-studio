import { readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = resolve(appRoot, 'dist');
const manifest = JSON.parse(readFileSync(resolve(distRoot, '.vite', 'manifest.json'), 'utf8'));
const bundleModules = JSON.parse(readFileSync(resolve(distRoot, 'creator-bundle-modules.json'), 'utf8'));

const modeEntries = {
  bootstrap: ['index.html'],
  viewer: ['index.html', 'src/creatorViewerEntry.tsx'],
  studio: ['index.html', 'src/creatorStudioEntry.tsx'],
};
const modeBudgets = {
  bootstrap: { js: 450_000, css: 10_000 },
  viewer: { js: 550_000, css: 40_000 },
  studio: { js: 1_100_000, css: 550_000 },
};
const forbiddenByMode = {
  bootstrap: ['CreatorFileViewer', 'creatorStudioEntry', 'StudioWorkspace', 'CreatorScriptWorkspace'],
  viewer: [
    'creatorStudioEntry',
    'CreatorStudioApp',
    'StudioWorkspace',
    'CreatorScriptWorkspace',
    'opencut_wasm',
    'mediabunny-url-source',
    'ai-assistant-store',
    'directorTemporalPipeline',
  ],
  studio: ['EditorRoot', 'StudioWorkspace', 'CreatorScriptWorkspace', 'opencut_wasm', 'directorTemporalPipeline'],
};

function collectStaticRefs(entryKeys) {
  const visited = new Set();
  const visit = (key) => {
    if (visited.has(key)) return;
    const entry = manifest[key];
    if (!entry) throw new Error(`Thiếu Vite manifest entry: ${key}`);
    visited.add(key);
    for (const imported of entry.imports ?? []) visit(imported);
  };
  for (const key of entryKeys) visit(key);

  const refs = new Set();
  for (const key of visited) {
    const entry = manifest[key];
    if (entry.file) refs.add(entry.file);
    for (const css of entry.css ?? []) refs.add(css);
  }
  return [...refs];
}

function measure(refs, extension) {
  const files = refs.filter((ref) => ref.endsWith(extension));
  return files.reduce((total, ref) => {
    const path = resolve(distRoot, ref);
    const bytes = statSync(path).size;
    const gzipBytes = gzipSync(readFileSync(path)).byteLength;
    return { bytes: total.bytes + bytes, gzipBytes: total.gzipBytes + gzipBytes };
  }, { bytes: 0, gzipBytes: 0 });
}

const modes = {};
for (const [mode, entryKeys] of Object.entries(modeEntries)) {
  const refs = collectStaticRefs(entryKeys);
  const modules = [...new Set(refs.flatMap((ref) => bundleModules[ref] ?? []))];
  const violations = [...refs, ...modules]
    .filter((value) => forbiddenByMode[mode].some((name) => value.includes(name)));
  if (violations.length > 0) {
    throw new Error(`${mode} cold path đang tải module nặng: ${violations.join(', ')}`);
  }

  const js = measure(refs, '.js');
  const css = measure(refs, '.css');
  const budget = modeBudgets[mode];
  if (js.bytes > budget.js) throw new Error(`${mode} JS ${js.bytes} B vượt budget ${budget.js} B`);
  if (css.bytes > budget.css) throw new Error(`${mode} CSS ${css.bytes} B vượt budget ${budget.css} B`);
  for (const ref of refs.filter((entry) => entry.endsWith('.css'))) {
    if (readFileSync(resolve(distRoot, ref), 'utf8').includes('fonts.googleapis.com')) {
      throw new Error(`Creator build không được gọi Google Fonts: ${ref}`);
    }
  }

  modes[mode] = { refs: refs.length, modules: modules.length, js, css };
}

console.log(JSON.stringify({ modes }, null, 2));
