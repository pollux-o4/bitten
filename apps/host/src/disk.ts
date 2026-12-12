import { stat, statfs } from 'node:fs/promises';

/** 디스크 한 장의 크기와 남은 공간. dev가 같으면 같은 디스크다. 디스크 수치 계산은 여기 한 곳(HOST-003). */
export interface Disk {
  readonly dev: number;
  readonly total: number;
  readonly free: number;
}

export async function readDisk(dir: string): Promise<Disk> {
  const [st, fs] = await Promise.all([stat(dir), statfs(dir)]);
  return { dev: st.dev, total: fs.blocks * fs.bsize, free: fs.bavail * fs.bsize };
}
