import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { engineSpecs } from './config.ts';

describe('HOST-004 기본값', () => {
  it('host_004_no_env_means_no_engines', () => {
    expect(engineSpecs({})).toEqual([]);
    expect(engineSpecs({ BITTEN_ENGINES: '' })).toEqual([]);
  });
  it('host_004_reads_env_as_given', () => {
    expect(engineSpecs({ BITTEN_ENGINES: 'a=http://h:1, b=http://h:2' })).toEqual([
      { id: 'a', baseUrl: 'http://h:1' },
      { id: 'b', baseUrl: 'http://h:2' },
    ]);
  });
});

// 실제 host 프로세스를 개인 환경변수 없이 띄워 기본값을 종단 확인한다(가짜 엔진 경로를 거치지 않는다).
describe('HOST-004 실제 기동', () => {
  it('host_004_boot_without_env_has_no_engines', async () => {
    const { spawn } = await import('node:child_process');
    const { mkdtemp } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const port = 20000 + Math.floor(Math.random() * 20000);
    const data = await mkdtemp(`${tmpdir()}/bitten-boot-`);
    const env = {
      PATH: process.env.PATH ?? '',
      BITTEN_PORT: String(port),
      BITTEN_DATA_DIR: data,
      BITTEN_RELAY_URL: 'off',
    };
    const child = spawn(process.execPath, [fileURLToPath(new URL('./main.ts', import.meta.url))], {
      env,
      stdio: 'pipe',
    });
    try {
      await new Promise<void>((ok, fail) => {
        child.stdout.on('data', (b: Buffer) => b.toString().includes('bitten host') && ok());
        child.on('exit', (code) => fail(new Error(`host 종료 ${code}`)));
      });
      const res = await fetch(`http://127.0.0.1:${port}/api/engines`);
      expect(await res.json()).toEqual([]);
    } finally {
      child.kill();
    }
  }, 15_000);

  it('engineSpecs_splits_on_first_equals_and_trims', () => {
    expect(engineSpecs({ BITTEN_ENGINES: ' a = http://h:1/?q=1 , b = http://h:2 ' })).toEqual([
      { id: 'a', baseUrl: 'http://h:1/?q=1' },
      { id: 'b', baseUrl: 'http://h:2' },
    ]);
  });
});
