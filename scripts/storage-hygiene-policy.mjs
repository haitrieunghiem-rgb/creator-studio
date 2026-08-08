import { lstat, readdir, rm, statfs } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const GIB = 1024 ** 3;
const OWNED_E2E_REMOVE_OPTIONS = {
  recursive: true,
  force: true,
  maxRetries: 5,
  retryDelay: 200,
};

export const FREE_SPACE_WARN_BYTES = 40 * GIB;
export const FREE_SPACE_HARD_BYTES = 20 * GIB;
export const E2E_ROOT_WARN_COUNT = 25;
export const E2E_ROOT_HARD_COUNT = 150;
export const E2E_RETENTION_MS = 24 * 60 * 60 * 1000;

const OWNED_E2E_PATTERNS = [
  /^creator-e2e-/,
  /^creator-(?:e2e|fidelity|retention)-/,
  /^creator-community-(?:app-)?e2e-/,
];

function formatGiB(bytes) {
  return `${(bytes / GIB).toFixed(2)} GiB`;
}

export function isOwnedE2eTempName(name) {
  return OWNED_E2E_PATTERNS.some((pattern) => pattern.test(name));
}

function assertOwnedDirectChild(candidate, tempRoot) {
  const resolvedRoot = path.resolve(tempRoot);
  const resolvedCandidate = path.resolve(candidate);
  if (path.dirname(resolvedCandidate) !== resolvedRoot) {
    throw new Error(`Refusing cleanup outside a direct child of temp root: ${resolvedCandidate}`);
  }
  if (!isOwnedE2eTempName(path.basename(resolvedCandidate))) {
    throw new Error(`Refusing cleanup of a non-owned E2E root: ${resolvedCandidate}`);
  }
  return resolvedCandidate;
}

function assertDescendant(candidate, ownerRoot) {
  const relative = path.relative(path.resolve(ownerRoot), path.resolve(candidate));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Refusing cleanup outside the owned run root: ${candidate}`);
  }
}

export function evaluateStoragePolicy({ freeBytes, ownedRootCount, staleRootCount }) {
  const warnings = [];
  const errors = [];

  if (freeBytes < FREE_SPACE_HARD_BYTES) {
    errors.push(
      `Ổ chứa TEMP chỉ còn ${formatGiB(freeBytes)}; cần tối thiểu ${formatGiB(FREE_SPACE_HARD_BYTES)} để build/test.`,
    );
  } else if (freeBytes < FREE_SPACE_WARN_BYTES) {
    warnings.push(
      `Ổ chứa TEMP còn ${formatGiB(freeBytes)}; ngưỡng cảnh báo là ${formatGiB(FREE_SPACE_WARN_BYTES)}.`,
    );
  }

  const rootMessage = `${ownedRootCount} root E2E Creator (${staleRootCount} root cũ hơn 24 giờ)`;
  if (ownedRootCount >= E2E_ROOT_HARD_COUNT) {
    errors.push(`${rootMessage}; giới hạn cứng là ${E2E_ROOT_HARD_COUNT}.`);
  } else if (ownedRootCount >= E2E_ROOT_WARN_COUNT) {
    warnings.push(`${rootMessage}; ngưỡng cảnh báo là ${E2E_ROOT_WARN_COUNT}.`);
  }

  return { warnings, errors };
}

async function scanOwnedE2eRoots(tempRoot, nowMs = Date.now()) {
  const entries = await readdir(tempRoot, { withFileTypes: true });
  const roots = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.isSymbolicLink() || !isOwnedE2eTempName(entry.name)) continue;
    const fullPath = path.join(tempRoot, entry.name);
    try {
      const info = await lstat(fullPath);
      roots.push({
        name: entry.name,
        path: fullPath,
        stale: nowMs - info.mtimeMs >= E2E_RETENTION_MS,
      });
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }

  return roots;
}

async function inspectTree(root) {
  const rootInfo = await lstat(root);
  if (rootInfo.isSymbolicLink()) {
    return { bytes: 0, newestMtimeMs: rootInfo.mtimeMs, hasSymlink: true };
  }

  let bytes = rootInfo.isFile() ? rootInfo.size : 0;
  let newestMtimeMs = rootInfo.mtimeMs;
  let hasSymlink = false;

  if (!rootInfo.isDirectory()) return { bytes, newestMtimeMs, hasSymlink };

  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    const item = await inspectTree(path.join(root, entry.name));
    bytes += item.bytes;
    newestMtimeMs = Math.max(newestMtimeMs, item.newestMtimeMs);
    hasSymlink ||= item.hasSymlink;
  }
  return { bytes, newestMtimeMs, hasSymlink };
}

export async function cleanupStaleE2eRoots({
  tempRoot = os.tmpdir(),
  nowMs = Date.now(),
  apply = false,
} = {}) {
  const roots = await scanOwnedE2eRoots(tempRoot, nowMs);
  const candidates = [];
  const skippedSymlinks = [];

  for (const root of roots) {
    const ownedPath = assertOwnedDirectChild(root.path, tempRoot);
    try {
      const inspection = await inspectTree(ownedPath);
      if (inspection.hasSymlink) {
        skippedSymlinks.push(ownedPath);
      } else if (nowMs - inspection.newestMtimeMs >= E2E_RETENTION_MS) {
        candidates.push({ ...root, ...inspection });
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }

  candidates.sort((left, right) => left.name.localeCompare(right.name));
  const removed = [];
  if (apply) {
    for (const candidate of candidates) {
      await rm(candidate.path, OWNED_E2E_REMOVE_OPTIONS);
      removed.push(candidate.path);
    }
  }

  return { apply, candidates, removed, skippedSymlinks };
}

export async function removeOwnedE2eRunRoot(root, { tempRoot = os.tmpdir() } = {}) {
  const ownedRoot = assertOwnedDirectChild(root, tempRoot);
  await rm(ownedRoot, OWNED_E2E_REMOVE_OPTIONS);
}

export async function cleanupOwnedE2eRun({ root, appData, localAppData, passed, tempRoot = os.tmpdir() }) {
  const ownedRoot = assertOwnedDirectChild(root, tempRoot);
  if (passed) {
    await rm(ownedRoot, OWNED_E2E_REMOVE_OPTIONS);
    return;
  }

  for (const candidate of [appData, localAppData]) {
    if (!candidate) continue;
    assertDescendant(candidate, ownedRoot);
    await rm(candidate, OWNED_E2E_REMOVE_OPTIONS);
  }
}

async function getFreeBytes(tempRoot) {
  const stats = await statfs(tempRoot, { bigint: true });
  return Number(stats.bavail * stats.bsize);
}

async function runCheck() {
  const tempRoot = os.tmpdir();
  const nowMs = Date.now();
  const [freeBytes, roots] = await Promise.all([
    getFreeBytes(tempRoot),
    scanOwnedE2eRoots(tempRoot, nowMs),
  ]);
  const staleRootCount = roots.filter((root) => root.stale).length;
  const result = evaluateStoragePolicy({
    freeBytes,
    ownedRootCount: roots.length,
    staleRootCount,
  });

  console.log(`[storage] TEMP=${tempRoot}`);
  console.log(`[storage] Trống=${formatGiB(freeBytes)}; E2E roots=${roots.length}; cũ >24h=${staleRootCount}`);
  for (const warning of result.warnings) console.warn(`[storage] CẢNH BÁO: ${warning}`);
  for (const error of result.errors) console.error(`[storage] CHẶN: ${error}`);
  if (result.errors.length > 0) {
    console.error('[storage] Chạy `pnpm storage:clean` để xem dry-run trước khi xin phép xóa.');
    process.exitCode = 1;
  }
}

async function runCleanup(apply) {
  const result = await cleanupStaleE2eRoots({ apply });
  const bytes = result.candidates.reduce((total, item) => total + item.bytes, 0);
  const mode = apply ? 'APPLY' : 'DRY-RUN';
  console.log(`[storage] ${mode}: ${result.candidates.length} root E2E cũ >24h, ${formatGiB(bytes)}.`);
  for (const candidate of result.candidates.slice(0, 20)) {
    console.log(`[storage] ${formatGiB(candidate.bytes)}  ${candidate.path}`);
  }
  if (result.candidates.length > 20) {
    console.log(`[storage] ... và ${result.candidates.length - 20} root khác.`);
  }
  if (result.skippedSymlinks.length > 0) {
    console.warn(`[storage] Bỏ qua ${result.skippedSymlinks.length} root có symlink/junction.`);
  }
  if (!apply && result.candidates.length > 0) {
    console.log('[storage] Chưa xóa gì. Sau khi được xác nhận: `pnpm storage:clean -- --apply`.');
  }
}

async function main() {
  const command = process.argv[2] ?? 'check';
  if (command === 'check') return runCheck();
  if (command === 'clean') return runCleanup(process.argv.includes('--apply'));
  throw new Error(`Lệnh không hợp lệ: ${command}. Dùng check hoặc clean.`);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  main().catch((error) => {
    console.error(`[storage] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
