#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'out', 'cache', 'broadcast', '.git', 'coverage']);

const SECRET_PATTERNS = [
  { name: 'Hex Private Key (64 hex chars)', regex: /\b0x[a-fA-F0-9]{64}\b/g },
  { name: 'OpenAI/Stripe Secret Key', regex: /\bsk-[a-zA-Z0-9_-]{20,}\b/g },
  { name: 'GitHub PAT', regex: /\bghp_[a-zA-Z0-9]{36}\b/g },
  { name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Hardcoded CMC API Key', regex: /CMC_(?:PRO_)?API_KEY\s*[:=]\s*["']?[a-f0-9-]{20,}["']?/gi },
  { name: 'Hardcoded CMC Header Value', regex: /X-CMC_PRO_API_KEY["']?\s*[:=]\s*["']?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}["']?/gi },
  { name: 'Hardcoded Mnemonic/Seed', regex: /(?:MNEMONIC|SEED_PHRASE)\s*[:=]\s*["']?(?:[a-z]+\s+){11,23}[a-z]+["']?/gi }
];

const CLIENT_BUNDLE_FORBIDDEN = [
  { name: 'CMC Pro API Header in web/dist', regex: /X-CMC_PRO_API_KEY/g },
  { name: 'Direct CMC Pro API URL in web/dist', regex: /pro-api\.coinmarketcap\.com/g },
  { name: 'UUID-format CMC Key in web/dist', regex: /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi }
];

function getFilesToScan() {
  try {
    const out = execSync('git ls-files --cached --others --exclude-standard', {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8'
    });
    return { files: out.split(/\r?\n/).filter(Boolean), fromGit: true };
  } catch {
    const gitignorePath = join(ROOT, '.gitignore');
    const gitignoreText = existsSync(gitignorePath) ? readFileSync(gitignorePath, 'utf8') : '';
    const envIgnored = /^\.env\s*$/m.test(gitignoreText);
    const files = [];
    function walk(dir) {
      for (const entry of readdirSync(dir)) {
        if (IGNORE_DIRS.has(entry)) continue;
        if (envIgnored && (entry === '.env' || (entry.startsWith('.env.') && entry !== '.env.example'))) continue;
        const full = join(dir, entry);
        const st = statSync(full);
        if (st.isDirectory()) walk(full);
        else files.push(relative(ROOT, full));
      }
    }
    walk(ROOT);
    return { files, fromGit: false };
  }
}

function scanClientBundle() {
  const distDir = join(ROOT, 'web', 'dist');
  if (!existsSync(distDir)) return { scanned: 0, violations: 0 };
  let scanned = 0;
  let violations = 0;

  function walk(dir) {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else {
        scanned++;
        let content;
        try {
          content = readFileSync(full, 'utf8');
        } catch {
          continue;
        }
        for (const { name, regex } of CLIENT_BUNDLE_FORBIDDEN) {
          regex.lastIndex = 0;
          if (regex.test(content)) {
            console.error(`[LEAK] ${name} detected in ${relative(ROOT, full).replace(/\\/g, '/')}`);
            violations++;
          }
        }
      }
    }
  }
  walk(distDir);
  return { scanned, violations };
}

function scanGitHistory() {
  try {
    execSync('git rev-parse --is-inside-work-tree', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return { checked: false, violations: 0 };
  }

  let violations = 0;
  try {
    const committedFiles = execSync('git log --all --pretty=format: --name-only -- .', {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8'
    });
    for (const line of committedFiles.split(/\r?\n/)) {
      const normalized = line.trim().replace(/\\/g, '/');
      if (!normalized) continue;
      const base = normalized.split('/').pop() || '';
      if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') {
        console.error(`[LEAK] Forbidden .env file found in git history: ${normalized}`);
        violations++;
      }
    }

    const diffLog = execSync('git log -p --all -- .', {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024
    });
    for (const { name, regex } of SECRET_PATTERNS) {
      regex.lastIndex = 0;
      if (regex.test(diffLog)) {
        console.error(`[LEAK] ${name} detected in git commit history`);
        violations++;
      }
    }
  } catch {
    return { checked: false, violations: 0 };
  }
  return { checked: true, violations };
}

const { files } = getFilesToScan();
let violations = 0;

for (const file of files) {
  const normalized = file.replace(/\\/g, '/');
  const base = normalized.split('/').pop() || '';

  if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') {
    console.error(`[LEAK] Forbidden env file tracked/present: ${normalized}`);
    violations++;
    continue;
  }
  if (base.endsWith('.key')) {
    console.error(`[LEAK] Forbidden key file tracked/present: ${normalized}`);
    violations++;
    continue;
  }
  if (normalized.endsWith('check-leaks.mjs')) continue;

  const fullPath = join(ROOT, file);
  if (!existsSync(fullPath)) continue;
  let content;
  try {
    content = readFileSync(fullPath, 'utf8');
  } catch {
    continue;
  }

  for (const { name, regex } of SECRET_PATTERNS) {
    regex.lastIndex = 0;
    if (regex.test(content)) {
      console.error(`[LEAK] ${name} detected in ${normalized}`);
      violations++;
    }
  }
}

const distResult = scanClientBundle();
violations += distResult.violations;

const gitResult = scanGitHistory();
violations += gitResult.violations;

if (violations > 0) {
  console.error(`\ncheck-leaks: FAILED with ${violations} violation(s).`);
  process.exit(1);
}

console.log(
  `check-leaks: OK (${files.length} repo files + ${distResult.scanned} web/dist files scanned, git history checked: ${gitResult.checked}, 0 leaks).`
);
