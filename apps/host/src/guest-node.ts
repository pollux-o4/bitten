// SHARE-002 보호 모드: 게스트 노드(apps/guest-node) 프로세스를 켜고 끈다. 상태 판단은 이 한 곳에서만 한다.
import { spawn } from 'node:child_process';
import { hostname } from 'node:os';
import { join } from 'node:path';
import type { GuestNodeDto, GuestNodeState } from '@bitten/contracts';
import { HttpError } from './errors.ts';

/** 실행 중인 노드. 테스트는 가짜로 바꿔 끼운다. */
interface GuestProcess {
  /** 노드가 게스트 tailnet에 붙어 친구용 주소를 알 때 한 번. */
  onReady(cb: (url: string) => void): void;
  onExit(cb: () => void): void;
  stop(): void;
}
export type GuestLauncher = () => GuestProcess;

export function createGuestNode(launch: GuestLauncher | undefined) {
  let proc: GuestProcess | undefined;
  let state: GuestNodeState = launch ? 'off' : 'unavailable';
  let url: string | undefined;
  const settle = (next: GuestNodeState) => {
    state = next;
    url = undefined;
  };
  return {
    state: (): GuestNodeDto => (url ? { state, url } : { state }),
    set(on: boolean): void {
      if (!launch) throw new HttpError(409, 'guest node not configured', 'share.guestNodeUnavailable');
      if (on === (state === 'on' || state === 'starting')) return;
      if (!on) {
        const p = proc;
        proc = undefined;
        settle('off');
        p?.stop();
        return;
      }
      const p = launch();
      proc = p;
      settle('starting');
      // 끈 뒤에 온 알림·종료는 무시한다. 끄기 요청 없이 끝나면 멈춤.
      p.onReady((u) => {
        if (proc !== p) return;
        state = 'on';
        url = u;
      });
      p.onExit(() => {
        if (proc !== p) return;
        proc = undefined;
        settle('stopped');
      });
    },
  };
}
export type GuestNode = ReturnType<typeof createGuestNode>;

/** 실행 파일·인증 키·참가자 화면 묶음이 모두 있을 때만 실제 실행기(CFG-001: 값은 환경 변수). 인증 키는 노드에만 넘긴다. */
export function guestLauncherFromEnv(
  env: NodeJS.ProcessEnv,
  dataDir: string,
  hostUrl: () => string,
): GuestLauncher | undefined {
  const bin = env.BITTEN_GUEST_NODE_BIN;
  const authKey = env.BITTEN_GUEST_AUTHKEY;
  const web = env.BITTEN_GUEST_WEB_DIR; // apps/web `build:guest` 결과. 없으면 친구 화면이 열리지 않으므로 준비 안 됨.
  if (!bin || !authKey || !web) return undefined;
  return () => {
    const child = spawn(bin, [], {
      stdio: ['ignore', 'pipe', 'ignore'],
      env: {
        PATH: env.PATH,
        BITTEN_HOST_URL: hostUrl(),
        BITTEN_GUEST_AUTHKEY: authKey,
        BITTEN_GUEST_STATE_DIR: join(dataDir, 'guest-node'),
        BITTEN_GUEST_WEB_DIR: web,
        BITTEN_GUEST_HOSTNAME: guestHostname(hostname()),
      },
    });
    child.on('error', (err) => console.error('guest node failed', err.message));
    return {
      onReady: (cb) => onUrlLine(child.stdout, cb),
      onExit: (cb) => void child.once('close', cb),
      stop: () => void child.kill(),
    };
  };
}

/**
 * 게스트 tailnet 안 노드 이름 = 이 PC 이름(친구 화면의 "○○님의 PC"가 다른 접속 방식과 같게, SHARE-002 4항).
 * tailnet 이름 규칙(영문 소문자·숫자·하이픈 63자)에 맞추고, 남는 게 없으면 bitten.
 */
export const guestHostname = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63) || 'bitten';

/** 노드 표준 출력의 `url https://…` 첫 줄(apps/guest-node main.go와 짝). */
const URL_LINE = /^url (https:\/\/\S+)$/m;
function onUrlLine(out: NodeJS.ReadableStream, cb: (url: string) => void): void {
  let buf = '';
  const read = (chunk: Buffer | string) => {
    buf += chunk.toString();
    const m = URL_LINE.exec(buf);
    if (m?.[1]) {
      out.off('data', read);
      cb(m[1]);
    } else if (buf.length > 4096) buf = buf.slice(-512);
  };
  out.on('data', read);
}
