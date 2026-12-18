import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveWorkerTokensPath, syncWorkerTokens, type WorkerTokensFs } from './worker-tokens.ts';

const dirs: string[] = [];
const makeTempPath = () => {
  const dir = mkdtempSync(join(tmpdir(), 'bitten-wt-'));
  dirs.push(dir);
  return join(dir, 'sub', 'tokens.json');
};

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop() ?? '', { recursive: true, force: true });
});

describe('host_006_worker_tokens', () => {
  it('host_006_worker_tokens_filter_and_origin: worker이며 token 있는 기록만 소문자·기본포트 생략 origin으로 쓴다', () => {
    const path = makeTempPath();
    const wrote = syncWorkerTokens(
      [
        { role: 'worker', url: 'HTTPS://A.Example.COM:443/path', token: 'tok-a' },
        { role: 'worker', url: 'http://B.Example.COM:80/', token: 'tok-b' },
        { role: 'worker', url: 'http://c.example.com:8188/api', token: 'tok-c' },
        { role: 'worker', url: 'https://no-token.example.com' },
        { url: 'https://normal-engine.example.com', token: 'ignored' },
      ],
      path,
    );
    expect(wrote).toBe(true);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({
      'http://b.example.com': 'tok-b',
      'http://c.example.com:8188': 'tok-c',
      'https://a.example.com': 'tok-a',
    });
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  it('host_006_worker_tokens_skip_unchanged: 내용이 같으면 다시 쓰지 않는다', () => {
    const path = makeTempPath();
    const records = [{ role: 'worker' as const, url: 'https://w.example.com', token: 't1' }];
    expect(syncWorkerTokens(records, path)).toBe(true);

    const writeFileSync = vi.fn();
    const renameSync = vi.fn();
    const fs: WorkerTokensFs = {
      readFileSync,
      writeFileSync: writeFileSync as unknown as WorkerTokensFs['writeFileSync'],
      mkdirSync: vi.fn() as unknown as WorkerTokensFs['mkdirSync'],
      renameSync: renameSync as unknown as WorkerTokensFs['renameSync'],
      chmodSync: vi.fn() as unknown as WorkerTokensFs['chmodSync'],
    };
    expect(syncWorkerTokens(records, path, fs)).toBe(false);
    expect(writeFileSync).not.toHaveBeenCalled();
    expect(renameSync).not.toHaveBeenCalled();
  });

  it('host_006_worker_tokens_resolve_path: BITTEN_RW_TOKENS_FILE > RW_TOKENS_FILE > homedir 기본값 순으로 결정한다', () => {
    expect(resolveWorkerTokensPath({ BITTEN_RW_TOKENS_FILE: '/a.json', RW_TOKENS_FILE: '/b.json' }, '/home/u')).toBe(
      '/a.json',
    );
    expect(resolveWorkerTokensPath({ RW_TOKENS_FILE: '/b.json' }, '/home/u')).toBe('/b.json');
    expect(resolveWorkerTokensPath({}, '/home/u')).toBe(join('/home/u', '.config', 'remoteworker', 'tokens.json'));
  });
});
