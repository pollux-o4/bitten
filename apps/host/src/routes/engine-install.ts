// HOST-005 ComfyUI 자동 설치 계획·실행·상태 라우트.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { API } from '@bitten/contracts';
import * as v from 'valibot';
import {
  type InstallPorts,
  type InstallResult,
  type InstallSource,
  installEngine,
  type Step,
} from '../engine-install.ts';
import { createNodeInstallPorts } from '../engine-install-ports.ts';
import { HttpError } from '../errors.ts';
import { clearGpuRuntimeCache, getCachedGpuRuntime } from '../gpu-runtime.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';

const execFileAsync = promisify(execFile);

const StartInstallDto = v.object({
  consent: v.boolean(),
  dir: v.pipe(v.string(), v.minLength(1)),
});

export interface EngineInstallStatus {
  state: 'idle' | 'running' | 'done' | 'failed';
  step?: Step;
  detail?: string;
  result?: InstallResult;
}

export interface EngineInstallOverrides {
  ports?: InstallPorts;
  env?: NodeJS.ProcessEnv;
  runCmd?: (cmd: string, args: string[]) => Promise<string | undefined>;
}

let overrides: EngineInstallOverrides | undefined;
let currentStatus: EngineInstallStatus = { state: 'idle' };

export function setEngineInstallOverrides(next: EngineInstallOverrides | undefined): void {
  overrides = next;
  currentStatus = { state: 'idle' };
  clearGpuRuntimeCache();
}

function readInstallSource(env: NodeJS.ProcessEnv): InstallSource | undefined {
  const url = env.BITTEN_ENGINE_SOURCE_URL?.trim();
  const sha256 = env.BITTEN_ENGINE_SOURCE_SHA256?.trim();
  const bytes = Number(env.BITTEN_ENGINE_SOURCE_BYTES);
  if (!url || !sha256 || !Number.isFinite(bytes) || bytes <= 0) return undefined;
  return { url, sha256, bytes, license: 'GPL-3.0' };
}

async function defaultRunCmd(cmd: string, args: string[]): Promise<string | undefined> {
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout: 3_000 });
    return stdout;
  } catch {
    return undefined;
  }
}

export const engineInstallRoutes: Route[] = [
  route('GET', API.engineInstallPlan, async () => {
    const runCmd = overrides?.runCmd ?? defaultRunCmd;
    const env = overrides?.env ?? process.env;
    const gpu = await getCachedGpuRuntime(runCmd);
    const source = readInstallSource(env);
    return { json: source ? { gpu, source } : { gpu } };
  }),

  route('POST', API.engineInstalls, async ({ deps, who, req }) => {
    if (who.kind !== 'owner') {
      throw new HttpError(403, 'owner only', 'share.notAllowed');
    }
    const dto = parseDto(StartInstallDto, await readJson(req));
    const env = overrides?.env ?? process.env;
    const source = readInstallSource(env);
    if (!source) {
      throw new HttpError(400, 'engine install source not configured', 'request.invalid');
    }
    if (currentStatus.state === 'running') {
      throw new HttpError(409, 'engine install already running', 'request.invalid');
    }

    const ports =
      overrides?.ports ??
      createNodeInstallPorts({
        store: deps.store,
        engines: deps.engines,
        createEngine: deps.createEngine,
        now: deps.now,
      });

    currentStatus = { state: 'running', step: 'consent' };
    void installEngine(source, dto.dir, dto.consent, ports, (step, detail) => {
      currentStatus = {
        ...currentStatus,
        step,
        ...(detail !== undefined ? { detail } : {}),
      };
    }).then((result) => {
      currentStatus = {
        state: result.ok ? 'done' : 'failed',
        step: result.ok ? 'done' : 'failed',
        result,
      };
    });

    return { status: 202, json: currentStatus };
  }),

  route('GET', API.engineInstalls, () => ({
    json: currentStatus,
  })),
];
