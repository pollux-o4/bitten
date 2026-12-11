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

function candidatesFor(env: Record<string, string | undefined>, platform: NodeJS.Platform): string[] {
  if (platform === 'linux') {
    const dirs = new Set<string>(['/usr/bin']);
    if (env.PATH) {
      for (const dir of env.PATH.split(':')) {
        if (dir) dirs.add(dir);
      }
    }
    const list: string[] = [];
    for (const bin of LINUX_BINARIES) {
      for (const dir of dirs) {
        list.push(posix.join(dir, bin));
      }
    }
    return list;
  }

  if (platform === 'darwin') {
    return [...DARWIN_CANDIDATES];
  }

  if (platform === 'win32') {
    const bases = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter((v): v is string => Boolean(v));
    const list: string[] = [];
    for (const rel of WIN32_RELATIVES) {
      for (const base of bases) {
        list.push(win32.join(base, rel));
      }
    }
    return list;
  }

  return [];
}
