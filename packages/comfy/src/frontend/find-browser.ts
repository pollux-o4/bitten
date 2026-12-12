// 사용자 PC에 이미 깔린 Chromium 계열 브라우저 찾기.
import { posix, win32 } from 'node:path';

const LINUX_BINARIES = [
  'google-chrome',
  'google-chrome-stable',
  'chromium',
  'chromium-browser',
  'microsoft-edge',
  'microsoft-edge-stable',
  'brave-browser',
  'brave',
] as const;

const DARWIN_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
] as const;

const WIN32_RELATIVES = [
  'Google\\Chrome\\Application\\chrome.exe',
  'Chromium\\Application\\chrome.exe',
  'Microsoft\\Edge\\Application\\msedge.exe',
  'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
] as const;

/** 환경 변수와 플랫폼별 기본 경로에서 사용 가능한 Chromium 계열 브라우저를 찾는다. */
export function findBrowser(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
  exists: (p: string) => boolean,
): string | undefined {
  const override = env.BITTEN_BROWSER;
  if (override && exists(override)) {
    return override;
  }

  for (const candidate of candidatesFor(env, platform)) {
    if (exists(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

type Env = Record<string, string | undefined>;

/** 실행 파일 이름 × 디렉터리 조합(이름 우선 순서). */
function cross(names: readonly string[], dirs: Iterable<string>, join: (d: string, n: string) => string): string[] {
  const list: string[] = [];
  const all = [...dirs];
  for (const name of names) for (const dir of all) list.push(join(dir, name));
  return list;
}

// 운영체제별 후보 목록(Strategy).
const CANDIDATES: Partial<Record<NodeJS.Platform, (env: Env) => string[]>> = {
  linux: (env) => {
    const dirs = new Set<string>(['/usr/bin']);
    for (const dir of env.PATH?.split(':') ?? []) if (dir) dirs.add(dir);
    return cross(LINUX_BINARIES, dirs, posix.join);
  },
  darwin: () => [...DARWIN_CANDIDATES],
  win32: (env) => {
    const bases = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter((v): v is string => Boolean(v));
    return cross(WIN32_RELATIVES, bases, win32.join);
  },
};

function candidatesFor(env: Env, platform: NodeJS.Platform): string[] {
  return CANDIDATES[platform]?.(env) ?? [];
}
