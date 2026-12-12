// SHARE-002 보호 모드: 게스트 노드(apps/guest-node) 프로세스를 켜고 끈다. 상태 판단은 이 한 곳에서만 한다.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import type { GuestNodeState } from '@bitten/contracts';
import { HttpError } from './errors.ts';

/** 실행 중인 노드. 테스트는 가짜로 바꿔 끼운다. */
export interface GuestProcess {
  onExit(cb: () => void): void;
  stop(): void;
}
export type GuestLauncher = () => GuestProcess;

export function createGuestNode(launch: GuestLauncher | undefined) {
  let proc: GuestProcess | undefined;
  let state: GuestNodeState = launch ? 'off' : 'unavailable';
  return {
    state: (): GuestNodeState => state,
    set(on: boolean): void {
      if (!launch) throw new HttpError(409, 'guest node not configured', 'share.guestNodeUnavailable');
      if (on === (state === 'on')) return;
      if (!on) {
        const p = proc;
        proc = undefined;
        state = 'off';
        p?.stop();
        return;
      }
      const p = launch();
      proc = p;
      state = 'on';
      // 끄기 요청 없이 끝나면 멈춤. 끈 뒤의 종료는 무시한다.
      p.onExit(() => {
        if (proc !== p) return;
        proc = undefined;
        state = 'stopped';
      });
    },
  };
}
export type GuestNode = ReturnType<typeof createGuestNode>;

/** 실행 파일·인증 키가 모두 있을 때만 실제 실행기(CFG-001: 값은 환경 변수). 인증 키는 노드에만 넘긴다. */
export function guestLauncherFromEnv(
  env: NodeJS.ProcessEnv,
  dataDir: string,
  hostUrl: () => string,
): GuestLauncher | undefined {
  const bin = env.BITTEN_GUEST_NODE_BIN;
  const authKey = env.BITTEN_GUEST_AUTHKEY;
  if (!bin || !authKey) return undefined;
  return () => {
    const child = spawn(bin, [], {
      stdio: 'ignore',
      env: {
        PATH: env.PATH,
        BITTEN_HOST_URL: hostUrl(),
        BITTEN_GUEST_AUTHKEY: authKey,
        BITTEN_GUEST_STATE_DIR: join(dataDir, 'guest-node'),
      },
    });
    child.on('error', (err) => console.error('guest node failed', err.message));
    return { onExit: (cb) => void child.once('exit', cb), stop: () => void child.kill() };
  };
}
