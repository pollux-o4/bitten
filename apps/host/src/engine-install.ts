export type Step = 'consent' | 'download' | 'verify' | 'extract' | 'register' | 'done' | 'failed';

export interface InstallPorts {
  download(url: string, onBytes: (n: number) => void): Promise<Uint8Array | string>;
  sha256(file: Uint8Array | string): Promise<string>;
  extract(file: Uint8Array | string, dir: string): Promise<void>;
  register(dir: string): Promise<void>;
  freeBytes(dir: string): Promise<number>;
}

export interface InstallSource {
  url: string;
  sha256: string;
  bytes: number;
  license: 'GPL-3.0';
}

type InstallFailReason = 'no_consent' | 'no_space' | 'hash_mismatch' | 'download_failed' | 'extract_failed';

export type InstallResult = { ok: true } | { ok: false; reason: InstallFailReason };

const SPACE_MULTIPLIER = 2.5;

export async function installEngine(
  src: InstallSource,
  dir: string,
  consented: boolean,
  ports: InstallPorts,
  onStep: (s: Step, detail?: string) => void,
): Promise<InstallResult> {
  onStep('consent');
  if (!consented) {
    onStep('failed', 'no_consent');
    return { ok: false, reason: 'no_consent' };
  }

  const free = await ports.freeBytes(dir);
  if (free < src.bytes * SPACE_MULTIPLIER) {
    onStep('failed', 'no_space');
    return { ok: false, reason: 'no_space' };
  }

  onStep('download');
  let file: Uint8Array | string;
  try {
    file = await ports.download(src.url, (n) => onStep('download', String(n)));
  } catch {
    onStep('failed', 'download_failed');
    return { ok: false, reason: 'download_failed' };
  }

  onStep('verify');
  const actualHash = await ports.sha256(file);
  if (actualHash.toLowerCase() !== src.sha256.toLowerCase()) {
    onStep('failed', 'hash_mismatch');
    return { ok: false, reason: 'hash_mismatch' };
  }

  onStep('extract');
  try {
    await ports.extract(file, dir);
  } catch {
    onStep('failed', 'extract_failed');
    return { ok: false, reason: 'extract_failed' };
  }

  onStep('register');
  await ports.register(dir);

  onStep('done');
  return { ok: true };
}
