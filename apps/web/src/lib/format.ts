// 화면 표시용 순수 함수.
import type { Aspect, JobDto } from '@bitten/contracts';

export const ratioOf = (a: Aspect) => {
  const [w = 1, h = 1] = a.split(':').map(Number);
  return w / h;
};
export const ago = (t: number, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
};
export const statusText: Record<JobDto['status'], string> = {
  queued: '대기 중',
  running: '생성 중',
  done: '완료',
  failed: '실패',
  canceled: '취소됨',
};

/** 엔진 장치 문자열에서 사람이 읽을 GPU 이름만 남긴다(VD-01). 'cuda:0 AMD Radeon RX 9060 XT : native' → 'Radeon RX 9060 XT'. */
export const gpuName = (device = '') =>
  device
    .replace(/^cuda:\d+\s*/, '')
    .replace(/\s*:\s*\S+$/, '')
    .replace(/^(AMD|NVIDIA GeForce|NVIDIA)\s+/, '')
    .trim();

const duration = (s: number) => (s < 60 ? `${s}초` : `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`);

/** JOB-002: HUD 보조 문구. 단계 · 남은 시간 · 엔진. 대기 중이면 어느 엔진 대기열인지만. */
export function progressText(j: Pick<JobDto, 'status' | 'step' | 'steps' | 'eta'>, engine: string): string {
  if (j.status === 'queued') return `${engine} 대기열`;
  const parts: string[] = [];
  if (j.step !== undefined && j.steps) parts.push(`${j.step}/${j.steps}단계`);
  if (j.eta !== undefined) parts.push(j.eta <= 0 ? '곧 끝나요' : `약 ${duration(j.eta)}`);
  return [...parts, engine].join(' · ');
}

/** 이진 단위. host가 주는 메모리 GB(domain toGB)와 같아야 한 화면의 GB가 같은 뜻이 된다. */
const MIB = 2 ** 20;
const GIB = 2 ** 30;
/** 바이트 → GB 수(소수 없음). */
export const gib = (n: number) => n / GIB;
/** HOST-003: 디스크·모델 크기. 1GB 이상은 한 자리 GB, 아래는 MB. */
export const bytes = (n: number) => (n >= GIB ? `${gib(n).toFixed(1)}GB` : `${Math.round(n / MIB)}MB`);
