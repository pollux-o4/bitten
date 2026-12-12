import { stat, statfs } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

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

/** 마운트 지점 이름(볼륨 이름). 장치가 바뀌기 직전까지 부모로 올라간다. 루트면 빈 문자열(화면이 '시스템 디스크'로 부른다). */
export async function volumeName(dir: string, dev: number): Promise<string> {
  let at = resolve(dir);
  for (let up = dirname(at); up !== at; at = up, up = dirname(at)) {
    if ((await stat(up).catch(() => undefined))?.dev !== dev) break;
  }
  return basename(at);
}

/** 화면에 보낼 디스크 이름표(id = 장치 번호). */
export async function diskRef(dir: string): Promise<Disk & { id: string; name: string }> {
  const d = await readDisk(dir);
  return { ...d, id: String(d.dev), name: await volumeName(dir, d.dev) };
}
