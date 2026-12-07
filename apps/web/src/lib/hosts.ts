// HOST-001: 브라우저가 접속할 bitten host 서버 프로필 목록과 현재 선택을 localStorage에 저장한다.
export interface HostProfile {
  id: string;
  name: string;
  url: string;
}

export const DEFAULT_HOST: HostProfile = { id: 'default', name: '현재 서버', url: '' };

const HOSTS_KEY = 'bitten-hosts';
const ACTIVE_KEY = 'bitten-active-host';

type StorageLike = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

function resolveStorage(s?: StorageLike): StorageLike | undefined {
  if (s) return s;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** http:// 또는 https:// 주소만 허용하고 끝의 슬래시(/)를 모두 제거한다. */
export function normalizeHostUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  // 스킴 없이 넣은 `host:port`는 http로 본다(ComfyUI·tailnet 주소는 대개 http). 다른 스킴은 거절.
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) return undefined;
  const withScheme = hasScheme ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}

function sanitizeCustomHosts(items: unknown): HostProfile[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>([DEFAULT_HOST.id]);
  const out: HostProfile[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<HostProfile>;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const url = typeof raw.url === 'string' ? normalizeHostUrl(raw.url) : undefined;
    if (!id || !name || !url || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, url });
  }
  return out;
}

export function loadHosts(s?: StorageLike): HostProfile[] {
  const raw = resolveStorage(s)?.getItem(HOSTS_KEY);
  if (!raw) return [DEFAULT_HOST];
  try {
    return [DEFAULT_HOST, ...sanitizeCustomHosts(JSON.parse(raw))];
  } catch {
    return [DEFAULT_HOST];
  }
}

export function saveHosts(list: readonly HostProfile[], s?: StorageLike): void {
  const store = resolveStorage(s);
  if (!store) return;
  store.setItem(HOSTS_KEY, JSON.stringify(sanitizeCustomHosts(list)));
}

export function getActiveHostId(s?: StorageLike): string {
  const id = resolveStorage(s)?.getItem(ACTIVE_KEY);
  if (!id) return DEFAULT_HOST.id;
  return loadHosts(s).some((h) => h.id === id) ? id : DEFAULT_HOST.id;
}

export function setActiveHostId(id: string, s?: StorageLike): void {
  const store = resolveStorage(s);
  if (!store) return;
  const next = loadHosts(s).some((h) => h.id === id) ? id : DEFAULT_HOST.id;
  store.setItem(ACTIVE_KEY, next);
}

const PRIMARY_ENGINE_KEY = 'bitten.primaryEngine';

export function activeBaseUrl(s?: StorageLike): string {
  const hosts = loadHosts(s);
  const id = getActiveHostId(s);
  return hosts.find((h) => h.id === id)?.url ?? '';
}

export function getPrimaryEngine(s?: StorageLike): string {
  return resolveStorage(s)?.getItem(PRIMARY_ENGINE_KEY) || 'auto';
}

export function setPrimaryEngine(id: string, s?: StorageLike): void {
  const store = resolveStorage(s);
  if (!store) return;
  store.setItem(PRIMARY_ENGINE_KEY, id || 'auto');
}
