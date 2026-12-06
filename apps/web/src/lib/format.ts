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
