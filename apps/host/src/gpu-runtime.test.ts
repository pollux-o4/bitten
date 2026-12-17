import { describe, expect, it } from 'vitest';
import { detectGpuRuntime, probeGpu } from './gpu-runtime.ts';

describe('HOST-004 · GPU 런타임 감지', () => {
  it('host_004_gpu_runtime_detect_win_nvidia_multi_gpu', () => {
    const result = detectGpuRuntime({
      platform: 'win32',
      arch: 'x64',
      nvidiaSmi: ['NVIDIA GeForce RTX 3060, 12288', 'NVIDIA GeForce RTX 4090, 24564'].join('\n'),
    });

    expect(result).toEqual({
      vendor: 'nvidia',
      vramGiB: 24,
      route: 'win-nvidia-portable',
    });
  });

  it('host_004_gpu_runtime_detect_mac_arm', () => {
    const result = detectGpuRuntime({
      platform: 'darwin',
      arch: 'arm64',
    });

    expect(result).toEqual({
      vendor: 'apple',
      route: 'mac-desktop',
    });
  });

  it('host_004_gpu_runtime_detect_linux_amd_guide', () => {
    const result = detectGpuRuntime({
      platform: 'linux',
      arch: 'x64',
      rocmSmi: 'GPU[0] : Card Series: AMD Radeon RX 7900 XTX',
    });

    expect(result).toEqual({
      vendor: 'amd',
      route: 'guide',
    });
  });

  it('host_004_gpu_runtime_detect_malformed_output_none_guide', () => {
    const result = detectGpuRuntime({
      platform: 'win32',
      arch: 'x64',
      nvidiaSmi: 'NVIDIA-SMI has failed because it could not communicate\nGPU, N/A',
      rocmSmi: '   ',
    });

    expect(result).toEqual({
      vendor: 'none',
      route: 'guide',
    });
  });

  it('host_004_gpu_runtime_detect_probe_injects_runner', async () => {
    const calls: Array<{ cmd: string; args: string[] }> = [];
    const probe = await probeGpu(async (cmd, args) => {
      calls.push({ cmd, args });
      if (cmd === 'nvidia-smi') return 'NVIDIA GeForce RTX 4070, 12288';
      return undefined;
    });

    expect(probe.platform).toBe(process.platform);
    expect(probe.arch).toBe(process.arch);
    if (process.platform === 'darwin' && process.arch === 'arm64') {
      expect(calls).toHaveLength(0);
    } else {
      expect(calls.map((c) => c.cmd)).toEqual(['nvidia-smi', 'rocm-smi']);
      expect(probe.nvidiaSmi).toBe('NVIDIA GeForce RTX 4070, 12288');
      expect(probe.rocmSmi).toBeUndefined();
    }
  });
});
