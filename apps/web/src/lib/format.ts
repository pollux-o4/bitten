import type { Aspect, JobDto } from '@bitten/contracts';
import { locale, t } from '@bitten/ui';

export const ratioOf = (a: Aspect) => {
  const [w = 1, h = 1] = a.split(':').map(Number);
  return w / h;
};
export const shapeOf = (r: number) => (r < 0.9 ? 3 / 4 : r > 1.1 ? 4 / 3 : 1);
export const softBreaks = (s: string) => s.replace(/([_\-./])/g, '$1\u200B').replace(/([a-z])([A-Z])/g, '$1\u200B$2');
export const ago = (at: number, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return t('time.ago.now');
  if (s < 3600) return t('time.ago.minutes', { n: Math.floor(s / 60) });
  if (s < 86400) return t('time.ago.hours', { n: Math.floor(s / 3600) });
  if (s < 7 * 86400) return t('time.ago.days', { n: Math.floor(s / 86400) });
  const day = new Date(at);
  const year = day.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric';
  return day.toLocaleDateString(locale(), { year, month: 'short', day: 'numeric' });
};
export const statusText: Record<JobDto['status'], string> = {
  queued: t('job.status.queued'),
  running: t('job.status.running'),
  done: t('job.status.done'),
  failed: t('job.status.failed'),
  canceled: t('job.status.canceled'),
};

// VD-01 · cfg-001-ok
export const gpuName = (device = '') =>
  device
    .replace(/^cuda:\d+\s*/, '')
    .replace(/\s*:\s*\S+$/, '')
    .replace(/^(AMD|NVIDIA GeForce|NVIDIA)\s+/, '')
    .trim();

const duration = (s: number) => {
  if (s < 60) return t('time.duration.seconds', { s });
  // 한 시간 이상은 큰 두 단위만(초는 잡음): 100시간 → '100시간', 1시간 5분 → '1시간 5분'
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const hm = Math.floor((s % 3600) / 60);
    return hm ? t('time.duration.hourMin', { h, m: hm }) : t('time.duration.hours', { h });
  }
  const m = Math.floor(s / 60);
  return s % 60 ? t('time.duration.minSec', { m, s: s % 60 }) : t('time.duration.minutes', { m });
};

export function progressText(j: Pick<JobDto, 'status' | 'step' | 'steps' | 'eta' | 'ahead'>, engine: string): string {
  if (j.status === 'queued')
    return j.ahead
      ? [t('job.wait.ahead', { n: j.ahead }), engine].filter(Boolean).join(' · ')
      : engine
        ? t('job.progress.queue', { engine })
        : '';
  return [...stepEta(j), engine].filter(Boolean).join(' · ');
}

function stepEta(j: Pick<JobDto, 'step' | 'steps' | 'eta'>): string[] {
  const parts: string[] = [];
  if (j.step !== undefined && j.steps) parts.push(t('job.progress.step', { step: j.step, steps: j.steps }));
  if (j.eta !== undefined)
    parts.push(j.eta <= 0 ? t('queue.eta.soon') : t('job.progress.eta', { time: duration(j.eta) }));
  return parts;
}

// host 메모리 GB(domain toGB)와 단위를 맞춤.
const MIB = 2 ** 20;
const GIB = 2 ** 30;
export const gib = (n: number) => n / GIB;
export const bytes = (n: number) =>
  n >= GIB
    ? `${gib(n).toFixed(1)}GB`
    : n >= MIB
      ? `${Math.round(n / MIB)}MB`
      : `${n > 0 ? Math.max(1, Math.round(n / 1024)) : 0}KB`;

export function chatStamp(at: number, now = Date.now()) {
  const day0 = (x: number) => new Date(x).setHours(0, 0, 0, 0);
  const d = Math.round((day0(now) - day0(at)) / 86400000);
  const x = new Date(at);
  const year = x.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric';
  const day =
    d <= 0
      ? t('gallery.day.today')
      : d === 1
        ? t('gallery.day.yesterday')
        : x.toLocaleDateString(locale(), { year, month: 'long', day: 'numeric', weekday: 'short' });
  return { day, clock: x.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }) };
}

export function dayGroups<T extends { createdAt: number }>(items: readonly T[], now = Date.now()) {
  const day = (at: number) => new Date(at).setHours(0, 0, 0, 0);
  const today = day(now);
  const label = (at: number) => {
    const d = Math.round((today - day(at)) / 86400000);
    if (d <= 0) return t('gallery.day.today');
    if (d === 1) return t('gallery.day.yesterday');
    if (d < 7) return t('gallery.day.week');
    const x = new Date(at);
    return t('gallery.day.month', { year: x.getFullYear(), month: x.getMonth() + 1 });
  };
  const groups: { label: string; items: T[] }[] = [];
  for (const it of items) {
    const l = label(it.createdAt);
    const last = groups.at(-1);
    if (last?.label === l) last.items.push(it);
    else groups.push({ label: l, items: [it] });
  }
  return groups;
}

// 수천 자 JSON을 스크린리더가 다 읽지 않게 첫 줄만.
export const altText = (prompt: string, max = 120) => {
  const source = looksStructured(prompt) ? proseIn(prompt) : prompt;
  const line = source.trim().split('\n')[0] ?? '';
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};
export const looksStructured = (prompt: string) => /^\s*[[{]/.test(prompt);
const PROSE_RANK: Record<string, number> = { prompt: 2, positive: 2, text: 1 };
function proseIn(raw: string): string {
  let best = '';
  let rank = -1;
  const walk = (v: unknown, key: string): void => {
    if (typeof v === 'string') {
      const r = PROSE_RANK[key] ?? 0;
      if (v.includes(' ') && (r > rank || (r === rank && v.length > best.length))) [best, rank] = [v, r];
    } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  try {
    walk(JSON.parse(raw), '');
  } catch {
    // 잘린 JSON 등은 대체 문구로.
  }
  return best || t('asset.alt.workflow');
}

export function gpuTime(sec: number): string {
  if (sec < 60) return t('settings.resource.sec', { n: Math.round(sec) });
  const min = Math.round(sec / 60);
  return min < 60
    ? t('settings.resource.min', { n: min })
    : t('settings.resource.hourMin', { h: Math.floor(min / 60), m: min % 60 });
}
