// HOST-008: 호스트 목록(localStorage 'bitten.hosts')
import * as v from 'valibot';

export const HOST_BOOK_KEY = 'bitten.hosts';
export const HOST_BOOK_MAX = 20;
const LIVE_MS = 5 * 60_000;

const HostEntrySchema = v.object({
  url: v.string(),
  label: v.string(),
  role: v.picklist(['owner', 'member']),
  kind: v.picklist(['pc', 'colab']),
  lastSeen: v.number(),
  endsAt: v.optional(v.number()),
});
export type HostEntry = v.InferOutput<typeof HostEntrySchema>;
export type HostStatus = 'live' | 'seen' | 'ended';

/** # 조각과 끝 슬래시를 떼어 같은 호스트 주소를 하나로 맞춘다. */
export function normalizeHostUrl(raw: string): string {
  return (raw.split('#', 1)[0] ?? '').replace(/\/+$/, '');
}

export function upsertHost(
  list: readonly HostEntry[],
  entry: Omit<HostEntry, 'lastSeen'> & { lastSeen?: number },
  now: number,
): HostEntry[] {
  const url = normalizeHostUrl(entry.url);
  let existing: HostEntry | undefined;
  const rest: HostEntry[] = [];
  for (const item of list) {
    if (normalizeHostUrl(item.url) === url) existing = item;
    else rest.push(item);
  }
  const next: HostEntry = {
    url,
    label: existing?.label || entry.label,
    role: entry.role,
    kind: entry.kind,
    lastSeen: entry.lastSeen ?? now,
    ...(entry.endsAt !== undefined ? { endsAt: entry.endsAt } : {}),
  };
  return [next, ...rest].sort((a, b) => b.lastSeen - a.lastSeen).slice(0, HOST_BOOK_MAX);
}

export function hostStatus(entry: Pick<HostEntry, 'lastSeen' | 'endsAt'>, now: number): HostStatus {
  if (entry.endsAt !== undefined && entry.endsAt <= now) return 'ended';
  if (now - entry.lastSeen <= LIVE_MS) return 'live';
  return 'seen';
}

export function renameHost(list: readonly HostEntry[], url: string, label: string): HostEntry[] {
  const target = normalizeHostUrl(url);
  const trimmed = label.trim();
  if (!trimmed) return [...list];
  return list.map((h) => (normalizeHostUrl(h.url) === target ? { ...h, label: trimmed } : h));
}

export function removeHost(list: readonly HostEntry[], url: string, currentUrl: string): HostEntry[] {
  const target = normalizeHostUrl(url);
  if (target === normalizeHostUrl(currentUrl)) return [...list];
  return list.filter((h) => normalizeHostUrl(h.url) !== target);
}

export function loadHostBook(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): HostEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(HOST_BOOK_KEY);
    if (!raw) return [];
    const parsed = v.safeParse(v.array(HostEntrySchema), JSON.parse(raw));
    return parsed.success ? parsed.output.slice(0, HOST_BOOK_MAX) : [];
  } catch {
    return [];
  }
}

export function saveHostBook(
  list: readonly HostEntry[],
  storage: Pick<Storage, 'setItem'> | undefined = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(HOST_BOOK_KEY, JSON.stringify(list.slice(0, HOST_BOOK_MAX)));
  } catch {}
}

/** 호스트 시작 주소: 중계 방이면 `<출처>/r/<방 ID>`, 아니면 출처. 화면 경로·# 키 조각은 뺀다. */
export function hostStartUrl(href: string): string {
  const u = new URL(href);
  const room = /^\/r\/[^/]+/.exec(u.pathname)?.[0] ?? '';
  return normalizeHostUrl(u.origin + room);
}
export function currentHostUrl(): string {
  return typeof location === 'undefined' ? '' : hostStartUrl(location.href);
}
const WRITE_EVERY_MS = 60_000;

export function recordHost(
  health: { session?: { kind: 'colab'; endsAt: number } | undefined },
  role: 'owner' | 'member',
  label: string,
  now = Date.now(),
): HostEntry[] {
  const url = currentHostUrl();
  if (!url) return [];
  const kind = health.session?.kind === 'colab' ? 'colab' : 'pc';
  const endsAt = health.session?.endsAt;
  const list = loadHostBook();
  const was = list.find((h) => h.url === url);
  // 폴링마다 쓰지 않는다: 처음·종류/끝 시각 변화·1분 지남일 때만.
  if (was && was.kind === kind && was.endsAt === endsAt && now - was.lastSeen < WRITE_EVERY_MS) return list;
  const next = upsertHost(list, { url, label, role, kind, ...(endsAt !== undefined ? { endsAt } : {}) }, now);
  saveHostBook(next);
  return next;
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
