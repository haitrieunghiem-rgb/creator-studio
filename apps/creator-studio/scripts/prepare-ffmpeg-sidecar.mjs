import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const packageIndex = require.resolve('ffmpeg-static');
const linkedPackageDir = path.dirname(packageIndex);
const packageVersion = require('ffmpeg-static/package.json').version;
const pnpmPackageDir = path.join(
  appDir,
  '..',
  '..',
  'node_modules',
  '.pnpm',
  `ffmpeg-static@${packageVersion}`,
  'node_modules',
  'ffmpeg-static',
);
const packageDir = [linkedPackageDir, pnpmPackageDir].find((candidate) => (
  existsSync(path.join(candidate, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'))
));
if (!packageDir) throw new Error(`Không tìm thấy binary ffmpeg-static ${packageVersion}`);
const extension = process.platform === 'win32' ? '.exe' : '';
const sourceBinary = path.join(packageDir, `ffmpeg${extension}`);
const sourceLicense = path.join(packageDir, 'LICENSE');
const targetTriple = execFileSync('rustc', ['--print', 'host-tuple'], { encoding: 'utf8' }).trim();
if (!targetTriple) throw new Error('Không xác định được Rust target triple cho FFmpeg sidecar');
if (!existsSync(sourceBinary) || !existsSync(sourceLicense)) {
  throw new Error(`ffmpeg-static chưa cài đủ binary/license tại ${packageDir}`);
}

const binariesDir = path.join(appDir, 'src-tauri', 'binaries');
mkdirSync(binariesDir, { recursive: true });
const targetBinary = path.join(binariesDir, `ffmpeg-${targetTriple}${extension}`);
const targetLicense = path.join(binariesDir, 'FFMPEG_LICENSE.txt');

function copyWhenChanged(source, target) {
  const sourceStat = statSync(source);
  if (existsSync(target) && statSync(target).size === sourceStat.size) return;
  copyFileSync(source, target);
}

copyWhenChanged(sourceBinary, targetBinary);
copyWhenChanged(sourceLicense, targetLicense);
console.log(`[Creator FFmpeg] ${targetBinary}`);
