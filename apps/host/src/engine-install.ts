import type { EngineInstallFailReasonDto, EngineInstallStepDto } from '@bitten/contracts';

export type Step = EngineInstallStepDto;
type InstallFailReason = EngineInstallFailReasonDto;
type DownloadedArtifact = Uint8Array | string | { file: Uint8Array | string; sha256: string };

export interface InstallPorts {
  download(url: string, onBytes: (n: number) => void): Promise<DownloadedArtifact>;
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

export type InstallResult = { ok: true } | { ok: false; reason: InstallFailReason };

const SPACE_MULTIPLIER = 2.5;

interface InstallContext {
  src: InstallSource;
  dir: string;
  consented: boolean;
  ports: InstallPorts;
  onStep: (s: Step, detail?: string) => void;
  file?: Uint8Array | string;
  actualHash?: string;
}

interface InstallStage {
  step?: Step;
  failReason?: InstallFailReason;
  run(ctx: InstallContext): Promise<InstallFailReason | undefined>;
}

const INSTALL_PIPELINE: readonly InstallStage[] = [
  {
    step: 'consent',
    async run(ctx) {
      return ctx.consented ? undefined : 'no_consent';
    },
  },
  {
    async run(ctx) {
      const free = await ctx.ports.freeBytes(ctx.dir);
      return free < ctx.src.bytes * SPACE_MULTIPLIER ? 'no_space' : undefined;
    },
  },
  {
    step: 'download',
    failReason: 'download_failed',
    async run(ctx) {
      const downloaded = await ctx.ports.download(ctx.src.url, (n) => ctx.onStep('download', String(n)));
      if (typeof downloaded === 'object' && !(downloaded instanceof Uint8Array)) {
        ctx.file = downloaded.file;
        ctx.actualHash = downloaded.sha256;
      } else {
        ctx.file = downloaded;
      }
      return undefined;
    },
  },
  {
    step: 'verify',
    async run(ctx) {
      const file = ctx.file;
      if (file === undefined) return 'download_failed';
      const actualHash = ctx.actualHash ?? (await ctx.ports.sha256(file));
      return actualHash.toLowerCase() === ctx.src.sha256.toLowerCase() ? undefined : 'hash_mismatch';
    },
  },
  {
    step: 'extract',
    failReason: 'extract_failed',
    async run(ctx) {
      if (ctx.file === undefined) return 'download_failed';
      await ctx.ports.extract(ctx.file, ctx.dir);
      return undefined;
    },
  },
  {
    step: 'register',
    async run(ctx) {
      await ctx.ports.register(ctx.dir);
      return undefined;
    },
  },
];

export async function installEngine(
  src: InstallSource,
  dir: string,
  consented: boolean,
  ports: InstallPorts,
  onStep: (s: Step, detail?: string) => void,
): Promise<InstallResult> {
  const ctx: InstallContext = { src, dir, consented, ports, onStep };

  for (const stage of INSTALL_PIPELINE) {
    if (stage.step) onStep(stage.step);
    let reason: InstallFailReason | undefined;
    try {
      reason = await stage.run(ctx);
    } catch (err) {
      if (!stage.failReason) throw err;
      reason = stage.failReason;
    }
    if (reason) {
      onStep('failed', reason);
      return { ok: false, reason };
    }
  }

  onStep('done');
  return { ok: true };
}
