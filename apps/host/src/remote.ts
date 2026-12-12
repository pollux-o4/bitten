// UI-008: 이 PC의 Tailscale 상태를 읽는다. 설정은 바꾸지 않는다(읽기 전용 명령만).
import { execFile } from 'node:child_process';
import type { RemoteDto } from '@bitten/contracts';

export type RemoteProbe = () => Promise<RemoteDto>;

interface Status {
  BackendState?: string;
  Self?: { TailscaleIPs?: string[]; UserID?: number };
  User?: Record<string, { LoginName?: string }>;
}
/** SHARE-001 13: 이 PC의 tailnet 로그인. 주인 판정에 쓴다. */
export type OwnerProbe = () => Promise<string | undefined>;
interface Serve {
  Web?: Record<string, unknown>;
  AllowFunnel?: Record<string, boolean>;
}

/** 두 명령의 결과 → 상태(순수). status가 없으면 설치 안 됨, Running이 아니면 꺼짐, 연 HTTPS 주소는 serve 설정의 첫 :443, ip는 첫 IPv4. */
export function remoteFrom(status: Status | undefined, serve: Serve | undefined): RemoteDto {
  if (!status) return { tailscale: 'missing' };
  if (status.BackendState !== 'Running') return { tailscale: 'stopped' };
  const web = Object.keys(serve?.Web ?? {}).find((k) => k.endsWith(':443'));
  const ip = status.Self?.TailscaleIPs?.find((a) => !a.includes(':'));
  const funnel = Object.values(serve?.AllowFunnel ?? {}).some(Boolean);
  return {
    tailscale: 'running',
    ...(web ? { url: `https://${web.slice(0, -4)}` } : {}),
    ...(ip ? { ip } : {}),
    ...(funnel ? { funnel } : {}),
  };
}

const TIMEOUT_MS = 2000;
const readJson = (args: string[]) =>
  new Promise<unknown>((resolve) =>
    execFile('tailscale', args, { timeout: TIMEOUT_MS }, (err, out) => {
      if (err && !out) return resolve(undefined); // 없음·꺼짐 모두 출력이 없다
      try {
        resolve(JSON.parse(out));
      } catch {
        resolve(undefined);
      }
    }),
  );

export function createTailscaleProbe(): RemoteProbe {
  return async () => {
    const status = (await readJson(['status', '--json'])) as Status | undefined;
    const serve =
      status?.BackendState === 'Running' ? ((await readJson(['serve', 'status', '--json'])) as Serve) : undefined;
    return remoteFrom(status, serve);
  };
}

/** 이 PC에 로그인한 tailnet 사용자(순수). 연결 전이면 없음. */
export function ownerFrom(status: Status | undefined): string | undefined {
  if (status?.BackendState !== 'Running' || status.Self?.UserID === undefined) return undefined;
  return status.User?.[String(status.Self.UserID)]?.LoginName;
}

const OWNER_TTL_MS = 30_000;
/** 요청마다 부르므로 명령 결과를 잠시 기억한다(로그인은 거의 바뀌지 않는다). */
export function createTailscaleOwner(read = () => readJson(['status', '--json']), now = Date.now): OwnerProbe {
  let cached: { at: number; login: Promise<string | undefined> } | undefined;
  return () => {
    if (!cached || now() - cached.at >= OWNER_TTL_MS)
      cached = { at: now(), login: read().then((s) => ownerFrom(s as Status | undefined)) };
    return cached.login;
  };
}
