// UI-008
import type { RemoteDto } from '@bitten/contracts';
import { type LinkMapParts, t } from '@bitten/ui';
import type { Role } from './browser';
import { type InstallStatus, LOOK } from './status';

export type StepId = 'pcTailscale' | 'pcServe' | 'phoneTailscale' | 'phoneOpen' | 'install';

export interface StepCtx {
  role: Role;
  status: InstallStatus;
  onTailnet: boolean;
  remote?: RemoteDto;
  port: string;
}

export type Action =
  | { kind: 'link'; label: string; href: string }
  | { kind: 'copy'; label: string; value: string }
  | { kind: 'confirm'; label: string }
  | { kind: 'recheck' }
  | { kind: 'install' };

interface StepDef {
  short: (c: StepCtx) => string;
  title: (c: StepCtx) => string;
  note: (c: StepCtx) => string;
  actions: (c: StepCtx) => Action[];
  auto?: (c: StepCtx) => boolean | undefined;
  confirm?: 'install.step.installed' | 'install.step.opened';
}

const DOWNLOAD = 'https://tailscale.com/download';
const guideUrl = (url: string) => `${url}/#install`;
const known = <T>(c: StepCtx, f: (r: RemoteDto) => T) => (c.remote ? f(c.remote) : undefined);
const PC_NOTE = {
  missing: 'install.step.pcMissing',
  stopped: 'install.step.pcStopped',
  running: 'install.step.pcRunning',
} as const;

const STEPS: Record<StepId, StepDef> = {
  pcTailscale: {
    short: () => t('install.short.pc'),
    title: () => t('install.step.pcTitle'),
    note: (c) => t(c.remote ? PC_NOTE[c.remote.tailscale] : 'install.step.pcUnknown'),
    actions: (c) => [
      ...(c.remote?.tailscale === 'missing' || !c.remote
        ? [{ kind: 'link' as const, label: t('install.step.download'), href: DOWNLOAD }]
        : []),
      { kind: 'recheck' },
    ],
    auto: (c) => known(c, (r) => r.tailscale === 'running'),
    confirm: 'install.step.installed',
  },
  pcServe: {
    short: () => t('install.short.serve'),
    title: () => t('install.step.serveTitle'),
    note: (c) => c.remote?.url ?? t('install.step.serveNote'),
    actions: (c) => [
      { kind: 'copy', label: t('install.step.copyCommand'), value: `tailscale serve --bg ${c.port}` },
      { kind: 'recheck' },
    ],
    auto: (c) => known(c, (r) => Boolean(r.url)),
    confirm: 'install.step.opened',
  },
  phoneTailscale: {
    short: (c) => t(c.role === 'remote' ? 'install.short.tailscale' : 'install.short.phone'),
    title: (c) => t(c.role === 'remote' ? 'install.step.hereTitle' : 'install.step.phoneTitle'),
    note: () => t('install.step.phoneNote'),
    actions: () => [{ kind: 'link', label: t('install.step.download'), href: DOWNLOAD }],
    auto: (c) => (c.onTailnet ? true : undefined),
    confirm: 'install.step.installed',
  },
  phoneOpen: {
    short: () => t('install.short.open'),
    title: (c) => t(c.role === 'remote' ? 'install.step.reopenTitle' : 'install.step.openTitle'),
    note: (c) => c.remote?.url ?? t('install.step.openUnknown'),
    actions: (c) => {
      const url = c.remote?.url;
      if (!url) return [];
      return c.role === 'remote'
        ? [{ kind: 'link', label: t('install.step.openUrl'), href: guideUrl(url) }]
        : [{ kind: 'copy', label: t('install.step.copyUrl'), value: guideUrl(url) }];
    },
    // 다른 기기는 지금 주소로 판정, 방장 PC는 다른 기기를 볼 수 없어 사람이 확인.
    auto: (c) => (c.role === 'remote' ? c.onTailnet : undefined),
    confirm: 'install.step.opened',
  },
  install: {
    short: () => t('install.short.install'),
    title: () => t('install.step.installTitle'),
    note: (c) => (c.status === 'ready' ? t('settings.install.guideNote') : LOOK[c.status].note),
    actions: (c) => (c.status === 'ready' ? [{ kind: 'install' }] : []),
    auto: (c) => c.status === 'installed',
  },
};

// 기기에 저장된 확인 키 호환을 위해 phone* ID 유지.
const FLOWS: Record<Role, readonly StepId[]> = {
  server: ['pcTailscale', 'pcServe', 'phoneTailscale', 'phoneOpen'],
  remote: ['phoneTailscale', 'phoneOpen', 'install'],
};

const isDone = (id: StepId, c: StepCtx, confirmed: ReadonlySet<StepId>) => STEPS[id].auto?.(c) ?? confirmed.has(id);

export interface StepView {
  id: StepId;
  label: string;
  title: string;
  note: string;
  state: 'done' | 'current' | 'next';
  actions: Action[];
  confirm?: string;
}

export function stepsFor(c: StepCtx, confirmed: ReadonlySet<StepId>): StepView[] {
  let current = false;
  return FLOWS[c.role].map((id) => {
    const def = STEPS[id];
    const done = isDone(id, c, confirmed);
    const state = done ? 'done' : current ? 'next' : 'current';
    if (state === 'current') current = true;
    const manual = def.confirm && def.auto?.(c) === undefined;
    return {
      id,
      label: def.short(c),
      title: def.title(c),
      note: def.note(c),
      state,
      actions: state === 'current' ? def.actions(c) : [],
      ...(state === 'current' && manual && def.confirm ? { confirm: t(def.confirm) } : {}),
    };
  });
}

const PART: Record<StepId, keyof LinkMapParts> = {
  pcTailscale: 'pc',
  pcServe: 'link',
  phoneTailscale: 'phone',
  phoneOpen: 'link',
  install: 'app',
};
export function mapOf(views: readonly StepView[], role: Role): LinkMapParts {
  const parts: LinkMapParts = { pc: 'done', link: 'done', phone: 'done', app: role === 'server' ? 'off' : 'done' };
  const seen = new Set<keyof LinkMapParts>();
  for (const v of views) {
    const p = PART[v.id];
    const prev = seen.has(p) ? parts[p] : 'done';
    seen.add(p);
    parts[p] =
      prev === 'active' || v.state === 'current' ? 'active' : prev === 'off' || v.state === 'next' ? 'off' : 'done';
  }
  return parts;
}
