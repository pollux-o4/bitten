import { mkdtempSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API } from '@bitten/contracts';
import { expect } from 'vitest';
import { createApp } from './app.ts';
import {
  type InstallPorts,
  type InstallResult,
  type InstallSource,
  installEngine,
  type Step,
} from './engine-install.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { type EngineInstallStatus, setEngineInstallOverrides } from './routes/engine-install.ts';
import { createFileStore, type Store } from './store.ts';

// HOST-005 동작 사례의 정본은 features/HOST-005.feature.
const feature = await loadFeature('apps/host/features/HOST-005.feature');

const SOURCE: InstallSource = {
  url: 'https://example.invalid/comfyui.tar.gz',
  sha256: 'abc123def456',
  bytes: 1_000,
  license: 'GPL-3.0',
};
const TARGET_DIR = '/tmp/bitten-test-engine';

function createFakePorts(opts: { free?: number; hash?: string } = {}) {
  const calls: string[] = [];
  const ports: InstallPorts = {
    async freeBytes(dir) {
      calls.push(`freeBytes:${dir}`);
      return opts.free ?? 3_000;
    },
    async download(url, onBytes) {
      calls.push(`download:${url}`);
      onBytes(500);
      onBytes(1_000);
      return '/tmp/comfyui.tar.gz';
    },
    async sha256(file) {
      calls.push(`sha256:${String(file)}`);
      return opts.hash ?? SOURCE.sha256;
    },
    async extract(file, dir) {
      calls.push(`extract:${String(file)}:${dir}`);
    },
    async register(dir) {
      calls.push(`register:${dir}`);
    },
  };
  return { ports, calls };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'host_005_comfy_autoinstall 정상 설치는 동의·공간·다운로드·해시·압축해제·등록 순으로 끝난다',
    ({ Given, When, Then }) => {
      let ports: InstallPorts;
      let calls: string[];
      let steps: Step[];
      let result: InstallResult;

      Given('설치 소스와 충분한 남은 공간이 있고 사용자가 동의했다', () => {
        ({ ports, calls } = createFakePorts({ free: 2_500 }));
        steps = [];
      });

      When('엔진 자동 설치를 실행하면', async () => {
        result = await installEngine(SOURCE, TARGET_DIR, true, ports, (s) => steps.push(s));
      });

      Then('결과는 성공이고 모든 단계를 순서대로 거쳐 엔진이 등록된다', () => {
        expect(result).toEqual({ ok: true });
        expect(calls).toEqual([
          `freeBytes:${TARGET_DIR}`,
          `download:${SOURCE.url}`,
          'sha256:/tmp/comfyui.tar.gz',
          `extract:/tmp/comfyui.tar.gz:${TARGET_DIR}`,
          `register:${TARGET_DIR}`,
        ]);
        expect(steps).toEqual(['consent', 'download', 'download', 'download', 'verify', 'extract', 'register', 'done']);
      });
    },
  );

  Scenario('host_005_comfy_autoinstall 동의가 없으면 I/O 없이 no_consent로 멈춘다', ({ Given, When, Then }) => {
    let ports: InstallPorts;
    let calls: string[];
    let steps: Step[];
    let result: InstallResult;

    Given('설치 소스가 있고 사용자가 동의하지 않았다', () => {
      ({ ports, calls } = createFakePorts());
      steps = [];
    });

    When('엔진 자동 설치를 실행하면', async () => {
      result = await installEngine(SOURCE, TARGET_DIR, false, ports, (s) => steps.push(s));
    });

    Then('결과는 no_consent 실패이고 어떤 I/O 포트도 호출되지 않는다', () => {
      expect(result).toEqual({ ok: false, reason: 'no_consent' });
      expect(calls).toEqual([]);
      expect(steps).toEqual(['consent', 'failed']);
    });
  });

  Scenario(
    'host_005_comfy_autoinstall 남은 공간이 부족하면 다운로드 전에 no_space로 멈춘다',
    ({ Given, When, Then }) => {
      let ports: InstallPorts;
      let calls: string[];
      let steps: Step[];
      let result: InstallResult;

      Given('설치 소스의 2.5배보다 적은 남은 공간이 있고 사용자가 동의했다', () => {
        ({ ports, calls } = createFakePorts({ free: 2_499 }));
        steps = [];
      });

      When('엔진 자동 설치를 실행하면', async () => {
        result = await installEngine(SOURCE, TARGET_DIR, true, ports, (s) => steps.push(s));
      });

      Then('결과는 no_space 실패이고 다운로드는 호출되지 않는다', () => {
        expect(result).toEqual({ ok: false, reason: 'no_space' });
        expect(calls).toEqual([`freeBytes:${TARGET_DIR}`]);
        expect(steps).toEqual(['consent', 'failed']);
      });
    },
  );

  Scenario(
    'host_005_comfy_autoinstall 해시가 다르면 압축을 풀지 않고 hash_mismatch로 멈춘다',
    ({ Given, When, Then }) => {
      let ports: InstallPorts;
      let calls: string[];
      let steps: Step[];
      let result: InstallResult;

      Given('설치 소스와 충분한 남은 공간이 있고 다운로드 파일의 해시가 다르다', () => {
        ({ ports, calls } = createFakePorts({ hash: 'wrong-hash' }));
        steps = [];
      });

      When('엔진 자동 설치를 실행하면', async () => {
        result = await installEngine(SOURCE, TARGET_DIR, true, ports, (s) => steps.push(s));
      });

      Then('결과는 hash_mismatch 실패이고 압축 해제와 등록은 호출되지 않는다', () => {
        expect(result).toEqual({ ok: false, reason: 'hash_mismatch' });
        expect(calls).toEqual([`freeBytes:${TARGET_DIR}`, `download:${SOURCE.url}`, 'sha256:/tmp/comfyui.tar.gz']);
        expect(steps).toEqual(['consent', 'download', 'download', 'download', 'verify', 'failed']);
      });
    },
  );

  Scenario('host_005_install_wired 배선된 host 라우트에 POST하면 완료 상태가 된다', ({ Given, When, Then }) => {
    let server: Server;
    let store: Store;
    let baseUrl: string;
    let calls: string[];
    let postStatus = 0;

    Given('가짜 포트와 설치 원본 환경변수가 주입된 host 앱이 있다', async () => {
      const fake = createFakePorts({ free: 5_000 });
      calls = fake.calls;
      setEngineInstallOverrides({
        ports: fake.ports,
        runCmd: async () => undefined,
        env: {
          BITTEN_ENGINE_SOURCE_URL: SOURCE.url,
          BITTEN_ENGINE_SOURCE_SHA256: SOURCE.sha256,
          BITTEN_ENGINE_SOURCE_BYTES: String(SOURCE.bytes),
        },
      });
      store = createFileStore(mkdtempSync(join(tmpdir(), 'bitten-host005-')));
      server = createApp({ engines: createEngineRegistry(), store });
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      baseUrl = `http://127.0.0.1:${port}`;
    });

    When('방장이 엔진 설치 API에 동의로 POST 요청을 보내면', async () => {
      const res = await fetch(`${baseUrl}${API.engineInstalls}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ consent: true, dir: TARGET_DIR }),
      });
      postStatus = res.status;
    });

    Then('202로 수락되고 상태 조회에서 완료 결과가 반환된다', async () => {
      try {
        expect(postStatus).toBe(202);
        let status: EngineInstallStatus = { state: 'idle' };
        for (let i = 0; i < 20; i++) {
          const res = await fetch(`${baseUrl}${API.engineInstalls}`);
          status = (await res.json()) as EngineInstallStatus;
          if (status.state === 'done' || status.state === 'failed') break;
          await new Promise((r) => setTimeout(r, 10));
        }
        expect(status).toEqual({ state: 'done', step: 'done', result: { ok: true } });
        expect(calls).toEqual([
          `freeBytes:${TARGET_DIR}`,
          `download:${SOURCE.url}`,
          'sha256:/tmp/comfyui.tar.gz',
          `extract:/tmp/comfyui.tar.gz:${TARGET_DIR}`,
          `register:${TARGET_DIR}`,
        ]);
      } finally {
        setEngineInstallOverrides(undefined);
        await new Promise<void>((resolve) => server.close(() => resolve()));
        store.close();
      }
    });
  });
});
