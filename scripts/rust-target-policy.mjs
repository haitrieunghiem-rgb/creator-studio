import { access, readdir, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const WARN_LIMIT_BYTES = 8 * 1024 ** 3;
export const HARD_LIMIT_BYTES = 12 * 1024 ** 3;

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(scriptDir, '..');
const TARGET_DEFINITIONS = [
  { scope: 'creator-studio', relativePath: 'apps/creator-studio/src-tauri/target' },
];

function normalized(candidate) {
  const resolved = path.resolve(candidate).replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function allowedCargoTargets(repoRoot, scope) {
  const definitions = scope
    ? TARGET_DEFINITIONS.filter((definition) => definition.scope === scope)
    : TARGET_DEFINITIONS;
  const targets = definitions.map(({ relativePath }) => (
    path.resolve(repoRoot, relativePath)
  ));
  const allowed = targets.map(normalized);
  if (!scope || scope === 'creator-studio') {
    allowed.push(normalized(path.join(
      repoRoot, 'apps', 'creator-studio', 'src-tauri', 'target', 'e2e-cache',
    )));
  }
  return new Set(allowed);
}

function formatGiB(bytes) {
  return `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
}

export function isDynamicCargoTemp(name, hasCargoMarker) {
  return /^creator-/i.test(name) && hasCargoMarker;
}

export function evaluateRustTargetPolicy({
  repoRoot,
  scope,
  cargoTargetDir,
  targets,
  dynamicTargets,
}) {
  const warnings = [];
  const errors = [];

  if (cargoTargetDir && !allowedCargoTargets(repoRoot, scope).has(normalized(cargoTargetDir))) {
    errors.push(`CARGO_TARGET_DIR ngoài danh sách canonical: ${path.resolve(cargoTargetDir)}`);
  }

  for (const target of targets) {
    if (target.bytes >= HARD_LIMIT_BYTES) {
      errors.push(`Rust target vượt trần ${formatGiB(HARD_LIMIT_BYTES)}: ${target.path} (${formatGiB(target.bytes)})`);
      continue;
    }
    if (target.bytes >= WARN_LIMIT_BYTES) {
      warnings.push(`Rust target vượt mức cảnh báo ${formatGiB(WARN_LIMIT_BYTES)}: ${target.path} (${formatGiB(target.bytes)})`);
    }
  }

  for (const target of dynamicTargets) {
    errors.push(`Phát hiện target Rust động ngoài repo: ${target}`);
  }

  return { warnings, errors };
}

async function pathExists(candidate) {
  try {
    await access(candidate);
    return true;
  } catch {
    return false;
  }
}

async function directoryBytes(root) {
  if (!(await pathExists(root))) return 0;
  const directories = [root];
  let total = 0;

  while (directories.length) {
    const current = directories.pop();
    const entries = await readdir(current, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) directories.push(fullPath);
      else if (entry.isFile()) files.push(fullPath);
    }
    for (let index = 0; index < files.length; index += 256) {
      const batch = files.slice(index, index + 256);
      const stats = await Promise.all(batch.map((file) => stat(file)));
      total += stats.reduce((sum, item) => sum + item.size, 0);
    }
  }

  return total;
}

async function findDynamicTempTargets(tempRoot) {
  const entries = await readdir(tempRoot, { withFileTypes: true });
  const candidates = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^creator-/i.test(entry.name)) continue;
    const candidate = path.join(tempRoot, entry.name);
    const hasCargoMarker = await pathExists(path.join(candidate, 'CACHEDIR.TAG'))
      || await pathExists(path.join(candidate, '.rustc_info.json'));
    if (isDynamicCargoTemp(entry.name, hasCargoMarker)) {
      candidates.push(candidate);
    }
  }
  return candidates;
}

async function runCli() {
  const scopeIndex = process.argv.indexOf('--scope');
  const scope = scopeIndex >= 0 ? process.argv[scopeIndex + 1] : undefined;
  if (scope && !TARGET_DEFINITIONS.some((definition) => definition.scope === scope)) {
    throw new Error(`Rust target scope không hợp lệ: ${scope}`);
  }
  const targets = await Promise.all(TARGET_DEFINITIONS.map(async (definition) => {
    const targetPath = path.resolve(defaultRepoRoot, definition.relativePath);
    return {
      path: targetPath,
      bytes: await directoryBytes(targetPath),
    };
  }));
  const cargoTargetDir = process.env.CARGO_TARGET_DIR?.trim();
  const resolvedCargoTargetDir = cargoTargetDir
    ? path.resolve(process.cwd(), cargoTargetDir)
    : undefined;
  const result = evaluateRustTargetPolicy({
    repoRoot: defaultRepoRoot,
    scope,
    cargoTargetDir: resolvedCargoTargetDir,
    targets,
    dynamicTargets: await findDynamicTempTargets(os.tmpdir()),
  });

  for (const warning of result.warnings) console.warn(`[rust-target-guard] WARN: ${warning}`);
  for (const error of result.errors) console.error(`[rust-target-guard] BLOCK: ${error}`);
  if (result.errors.length) {
    console.error('[rust-target-guard] Dừng trước build. Dọn target cần xác nhận rõ; guard không tự xóa.');
    process.exitCode = 1;
    return;
  }
  console.log('[rust-target-guard] OK — không có target động hoặc target canonical vượt trần.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCli();
}
