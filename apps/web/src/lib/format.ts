// 화면 표시용 순수 함수.
import type { Aspect, JobDto } from '@bitten/contracts';
import { locale, t } from '@bitten/ui';

export const ratioOf = (a: Aspect) => {
  const [w = 1, h = 1] = a.split(':').map(Number);
  return w / h;
};
/** 홈 결과 칸 모양: 생성 비율을 세로(3:4)·정사각(1:1)·가로(4:3) 셋으로 묶는다. 칸이 비율마다 출렁이지 않고, 원본 비율은 크게 보기가 맡는다. */
export const shapeOf = (r: number) => (r < 0.9 ? 3 / 4 : r > 1.1 ? 4 / 3 : 1);
/** 파일식 이름(밑줄·하이픈·점·카멜)에 줄바꿈 기회(ZWSP)를 넣어 낱말 중간이 아닌 마디에서 접히게 한다. */
export const softBreaks = (s: string) => s.replace(/([_\-./])/g, '$1\u200B').replace(/([a-z])([A-Z])/g, '$1\u200B$2');
export const ago = (at: number, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return t('time.ago.now');
  if (s < 3600) return t('time.ago.minutes', { n: Math.floor(s / 60) });
  if (s < 86400) return t('time.ago.hours', { n: Math.floor(s / 3600) });
  // 일주일이 넘으면 「n일 전」보다 날짜가 바로 읽힌다(같은 해면 연도 생략).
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

/** 엔진 장치 문자열에서 사람이 읽을 GPU 이름만 남긴다(VD-01). 'cuda:0 AMD Radeon RX 9060 XT : native' → 'Radeon RX 9060 XT'. cfg-001-ok */
export const gpuName = (device = '') =>
  device
    .replace(/^cuda:\d+\s*/, '')
    .replace(/\s*:\s*\S+$/, '')
    .replace(/^(AMD|NVIDIA GeForce|NVIDIA)\s+/, '')
    .trim();

const duration = (s: number) => {
  if (s < 60) return t('time.duration.seconds', { s });
  const m = Math.floor(s / 60);
  return s % 60 ? t('time.duration.minSec', { m, s: s % 60 }) : t('time.duration.minutes', { m });
};

/** JOB-002: HUD 보조 문구. 단계 · 남은 시간 · 엔진. 대기 중이면 앞선 작업 수와 엔진만(내 작업 칸은 내 작업 이야기만). */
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

/** 이진 단위. host가 주는 메모리 GB(domain toGB)와 같아야 한 화면의 GB가 같은 뜻이 된다. */
const MIB = 2 ** 20;
const GIB = 2 ** 30;
/** 바이트 → GB 수(소수 없음). */
export const gib = (n: number) => n / GIB;
/** HOST-003: 디스크·모델 크기. 1GB 이상은 한 자리 GB, 1MB 이상은 MB, 그 아래는 KB(작은 설정 파일이 0MB로 보이지 않게). */
export const bytes = (n: number) =>
  n >= GIB
    ? `${gib(n).toFixed(1)}GB`
    : n >= MIB
      ? `${Math.round(n / MIB)}MB`
      : `${n > 0 ? Math.max(1, Math.round(n / 1024)) : 0}KB`;

/** SHARE-011 대화 시각(메신저 관례): 말풍선 아래는 시:분, 날이 바뀌면 가운데 날짜 줄(오늘·어제·요일 날짜). */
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

/** GAL: 갤러리 날짜 묶음(사진 앱 패턴). 최신순 입력의 순서를 지키고, 오늘·어제·이번 주·그 이전은 '<년>년 <월>월'. */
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

/** 사진 대체 글: 프롬프트 첫 줄을 짧게(수천 자 JSON을 스크린리더가 다 읽지 않게). 전체는 뷰어 시트가 보인다. */
export const altText = (prompt: string, max = 120) => {
  const source = looksStructured(prompt) ? proseIn(prompt) : prompt;
  const line = source.trim().split('\n')[0] ?? '';
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};
/** 구조화된 값(워크플로 JSON 등)을 붙여 넣은 프롬프트: 고정폭으로 보여 구조를 읽게 한다. */
export const looksStructured = (prompt: string) => /^\s*[[{]/.test(prompt);
/** 글 후보 키 순위: 사용자 프롬프트 키 > text > 그 밖(설명·시스템 지시 등). */
const PROSE_RANK: Record<string, number> = { prompt: 2, positive: 2, text: 1 };
/** 구조 값 안에서 사람이 쓴 글(공백 포함 문자열)을 키 순위, 같으면 길이로 고른다. 없거나 해석 실패면 대체 문구. 한 번 훑기 O(n). */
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
    // 잘린 JSON 등: 대체 문구로
  }
  return best || t('asset.alt.workflow');
}
