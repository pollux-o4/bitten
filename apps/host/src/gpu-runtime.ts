type InstallRoute = 'win-nvidia-portable' | 'mac-desktop' | 'guide';

export interface GpuProbe {
  platform: NodeJS.Platform;
  arch: string;
  nvidiaSmi?: string | undefined;
  rocmSmi?: string | undefined;
}

export interface GpuRuntime {
  vendor: 'nvidia' | 'amd' | 'apple' | 'none'; // cfg-001-ok: 감지 결과 이름(엔진 id 아님)
  vramGiB?: number;
  route: InstallRoute;
}

const NVIDIA_SMI_ARGS = ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'] as const;

const ROCM_SMI_ARGS = ['--showproductname'] as const;

function parseNvidiaMaxVramMiB(stdout: string | undefined): number | undefined {
  if (!stdout) return undefined;
  let maxMiB: number | undefined;
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const commaIdx = line.lastIndexOf(',');
    if (commaIdx <= 0) continue;
    const name = line.slice(0, commaIdx).trim();
    const memStr = line.slice(commaIdx + 1).trim();
    if (!name || !memStr) continue;
    const mib = Number(memStr);
    if (!Number.isFinite(mib) || mib <= 0) continue;
    if (maxMiB === undefined || mib > maxMiB) {
      maxMiB = mib;
    }
  }
  return maxMiB;
}

export function detectGpuRuntime(p: GpuProbe): GpuRuntime {
  if (p.platform === 'darwin' && p.arch === 'arm64') {
    return { vendor: 'apple', route: 'mac-desktop' };
  }

  const maxMiB = parseNvidiaMaxVramMiB(p.nvidiaSmi);
  if (maxMiB !== undefined) {
    const vramGiB = Math.round((maxMiB / 1024) * 10) / 10;
    const route: InstallRoute = p.platform === 'win32' ? 'win-nvidia-portable' : 'guide';
    return { vendor: 'nvidia', vramGiB, route }; // cfg-001-ok
  }

  if (p.rocmSmi && p.rocmSmi.trim().length > 0) {
    return { vendor: 'amd', route: 'guide' }; // cfg-001-ok
  }

  return { vendor: 'none', route: 'guide' };
}

export async function probeGpu(run: (cmd: string, args: string[]) => Promise<string | undefined>): Promise<GpuProbe> {
  const { platform, arch } = process;
  if (platform === 'darwin' && arch === 'arm64') {
    return { platform, arch };
  }
  const [nvidiaSmi, rocmSmi] = await Promise.all([
    run('nvidia-smi', [...NVIDIA_SMI_ARGS]),
    run('rocm-smi', [...ROCM_SMI_ARGS]),
  ]);
  return { platform, arch, nvidiaSmi, rocmSmi };
}

let cachedGpuRuntime: GpuRuntime | undefined;

export function clearGpuRuntimeCache(): void {
  cachedGpuRuntime = undefined;
}

export async function getCachedGpuRuntime(
  run: (cmd: string, args: string[]) => Promise<string | undefined>,
): Promise<GpuRuntime> {
  if (!cachedGpuRuntime) {
    cachedGpuRuntime = detectGpuRuntime(await probeGpu(run));
  }
  return cachedGpuRuntime;
}
