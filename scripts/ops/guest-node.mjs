import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmdirSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API } from '../../packages/contracts/src/paths.ts';

function build(path) {
  const target = resolve(path ?? process.env.BITTEN_GUEST_NODE_BIN ?? join(homedir(), '.local/bin/bitten-guest-node'));
  const dir = dirname(target);
  mkdirSync(dir, { recursive: true });
  const tmp = mkdtempSync(join(dir, '.bitten-guest-build-'));
  const bin = join(tmp, 'guest-node');
  try {
    execFileSync('go', ['build', '-trimpath', '-o', bin, '.'], {
      cwd: fileURLToPath(new URL('../../apps/guest-node', import.meta.url)),
      stdio: 'inherit',
    });
    renameSync(bin, target);
  } finally {
    if (existsSync(bin)) unlinkSync(bin);
    rmdirSync(tmp);
  }
  process.stdout.write(`BITTEN_GUEST_NODE_BIN=${target}\n`);
}

async function enable(endpoint) {
  const url = new URL(endpoint);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password)
    throw new Error('host 루프백 HTTP 주소를 지정하세요.');
  const response = await fetch(new URL(API.shareGuestNode, url), {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ on: true }),
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  await response.body?.cancel();
  if (response.status !== 204) throw new Error(`보호 모드 시작 요청 실패: HTTP ${response.status}`);
  process.stdout.write('보호 모드 시작 요청 완료. 게스트 기기에서 smoke를 실행하세요.\n');
}

async function smoke(endpoint) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.ts.net') || url.username || url.password)
    throw new Error('게스트 tailnet의 HTTPS 주소를 지정하세요.');
  for (const [path, expected] of [
    ['/', 200], // 참가자 화면 묶음(SHARE-002 4항)
    ['/index.html', 404], // 방장 화면은 묶음에 없음
    ['/api/settings', 403],
    [API.memberMe, 401],
  ]) {
    const response = await fetch(new URL(path, url), {
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (response.status !== expected) throw new Error(`${path}: ${expected} 기대, ${response.status} 응답`);
    process.stdout.write(`${path}: ${response.status}\n`);
  }
}

const [command, arg, ...extra] = process.argv.slice(2);
try {
  if (extra.length === 0 && command === 'build') build(arg);
  else if (extra.length === 0 && command === 'enable' && arg) await enable(arg);
  else if (extra.length === 0 && command === 'smoke' && arg) await smoke(arg);
  else throw new Error('사용법: build [출력 경로] | enable <host 루프백 주소> | smoke <게스트 HTTPS 주소>');
} catch (error) {
  console.error(error.code || error.cmd ? '작업 실패. 입력 경로와 도구를 확인하세요.' : error.message);
  process.exitCode = 1;
}
