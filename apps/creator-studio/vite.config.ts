import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(appDir, '../..');
const bundledFontDir = path.join(appDir, 'public/fonts');
const studioFontFiles = [
  'font-atlas.json',
  'space-grotesk-0.woff2',
  'space-grotesk-1.woff2',
  'space-grotesk-2.woff2',
  'hanken-grotesk-5.woff2',
  'hanken-grotesk-6.woff2',
  'hanken-grotesk-7.woff2',
  'jetbrains-mono-1.woff2',
  'jetbrains-mono-2.woff2',
  'jetbrains-mono-5.woff2',
];

function copyStudioFonts(): void {
  const outputDir = path.join(appDir, 'dist/fonts');
  fs.mkdirSync(outputDir, { recursive: true });
  for (const name of studioFontFiles) {
    const source = path.join(bundledFontDir, name);
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(outputDir, name));
  }
}

function studioFonts(): Plugin {
  return {
    name: 'creator-studio-fonts',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const match = request.url?.match(/^\/fonts\/([^/?#]+)(?:[?#].*)?$/u);
        const name = match ? decodeURIComponent(match[1]!) : '';
        if (!studioFontFiles.includes(name)) {
          next();
          return;
        }
        const source = path.join(bundledFontDir, name);
        if (!fs.existsSync(source)) {
          next();
          return;
        }
        response.setHeader('Content-Type', name.endsWith('.woff2')
          ? 'font/woff2'
          : name.endsWith('.woff')
            ? 'font/woff'
            : 'application/json');
        fs.createReadStream(source).pipe(response);
      });
    },
    closeBundle: copyStudioFonts,
  };
}

function localFontsOnly(): Plugin {
  return {
    name: 'creator-local-fonts-only',
    generateBundle(_options, bundle) {
      for (const asset of Object.values(bundle)) {
        if (asset.type !== 'asset' || !asset.fileName.endsWith('.css') || typeof asset.source !== 'string') continue;
        asset.source = asset.source.replace(
          /@import\s+(?:url\()?['"]?https:\/\/fonts\.googleapis\.com\/css2\?[^'"\)]+['"]?\)?;\s*/g,
          '',
        );
      }
    },
  };
}

function creatorBundleModules(): Plugin {
  return {
    name: 'creator-bundle-modules',
    generateBundle(_options, bundle) {
      const normalizeModuleId = (moduleId: string): string => (
        path.isAbsolute(moduleId) ? path.relative(repoRoot, moduleId).replaceAll('\\', '/') : moduleId
      );
      const modules = Object.fromEntries(Object.values(bundle)
        .filter((output) => output.type === 'chunk')
        .map((chunk) => [chunk.fileName, Object.keys(chunk.modules).map(normalizeModuleId)]));
      this.emitFile({
        type: 'asset',
        fileName: 'creator-bundle-modules.json',
        source: JSON.stringify({
          ...modules,
          $allModules: [...this.getModuleIds()].map(normalizeModuleId),
        }),
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    wasm(),
    topLevelAwait(),
    localFontsOnly(),
    creatorBundleModules(),
    studioFonts(),
  ],
  base: './',
  clearScreen: false,
  resolve: {
    alias: {
      '@core/i18n': path.join(appDir, 'src/creatorI18n.ts'),
      '@core': path.join(repoRoot, 'packages/core'),
      '@ui': path.join(repoRoot, 'packages/ui'),
      '@v3': path.join(repoRoot, 'packages/ui/features/mediaStudioV3'),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: ['konva', 'react-konva', 'lucide-react'],
  },
  server: {
    host: '127.0.0.1',
    port: 1420,
    strictPort: true,
  },
  build: {
    outDir: path.join(appDir, 'dist'),
    manifest: true,
    target: 'esnext',
    chunkSizeWarningLimit: 3_000,
  },
});
