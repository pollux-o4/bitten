import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SCAN_DIRS = ['apps/web/src', 'packages/ui/src'];
const RATCHET_PATH = join(ROOT, 'scripts/copy-ratchet.json');
const HANGUL_RE = /[\uAC00-\uD7A3]/;

function isExcluded(relPath) {
  const normalized = relPath.replace(/\\/g, '/');
  if (normalized.includes('/copy/') || normalized.startsWith('packages/ui/src/copy/')) return true;
  if (/\.(test|spec|stories)\.(ts|vue)$/.test(normalized)) return true;
  return false;
}

function collectFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (/\.(vue|ts)$/.test(entry)) {
      const rel = relative(ROOT, full);
      if (!isExcluded(rel)) results.push(full);
    }
  }
  return results;
}

function stripComments(source) {
  return source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, ''); // 줄 전체 주석만: 문자열 안 '//'를 자르지 않는다
}

function countHangulLiterals(filePath) {
  const raw = readFileSync(filePath, 'utf8');
  const cleaned = stripComments(raw);
  let count = 0;

  const stringRe = /'([^'\\\n]|\\.)*'|"([^"\\\n]|\\.)*"|`([^`\\]|\\.)*`/g;
  for (const match of cleaned.matchAll(stringRe)) {
    if (HANGUL_RE.test(match[0])) count += 1;
  }

  if (filePath.endsWith('.vue')) {
    const tplMatch = cleaned.match(/<template(?:\s[^>]*)?>([\s\S]*)<\/template>/);
    if (tplMatch) {
      const textRe = />([^<]+)</g;
      for (const match of tplMatch[1].matchAll(textRe)) {
        const text = match[1].trim();
        if (text && HANGUL_RE.test(text)) count += 1;
      }
    }
  }

  return count;
}

let total = 0;
for (const dir of SCAN_DIRS) {
  const absDir = join(ROOT, dir);
  for (const file of collectFiles(absDir)) {
    total += countHangulLiterals(file);
  }
}

if (process.argv.includes('--update')) {
  writeFileSync(RATCHET_PATH, `${JSON.stringify({ maxHangulLiterals: total }, null, 2)}\n`);
  process.stdout.write(`Updated copy ratchet: maxHangulLiterals=${total}\n`);
  process.exit(0);
}

const config = JSON.parse(readFileSync(RATCHET_PATH, 'utf8'));
if (total > config.maxHangulLiterals) {
  process.stderr.write(`Copy ratchet exceeded: found ${total} > max ${config.maxHangulLiterals}\n`);
  process.exit(1);
}

process.stdout.write(`Copy ratchet OK: ${total} <= ${config.maxHangulLiterals}\n`);
