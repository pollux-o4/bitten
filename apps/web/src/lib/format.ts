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

/** HOST-003: 디스크·모델 크기. 디스크 표기와 같은 1000 단위. */
export const bytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}GB` : `${Math.round(n / 1e6)}MB`);
