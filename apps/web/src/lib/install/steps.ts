// UI-008 단계별 설치 안내의 정본(순수): 기기별 순서, 단계마다 끝남 판정·글·할 일. 단계를 더할 때 고치는 곳은 이 파일 하나다.
import type { RemoteDto } from '@bitten/contracts';
import { type LinkMapParts, t } from '@bitten/ui';
import type { Role } from './browser';
import { type InstallStatus, LOOK } from './status';

export type StepId = 'pcTailscale' | 'pcServe' | 'phoneTailscale' | 'phoneOpen' | 'install';

/** 판정에 필요한 사실. remote가 없으면 host가 답하지 않은 것(사람 확인으로 대신). */
export interface StepCtx {
  /** 서버 PC인가 다른 기기(휴대폰·노트북)인가. */
  role: Role;
  status: InstallStatus;
  /** 지금 주소가 tailnet HTTPS인가(휴대폰에서 이미 Tailscale로 들어옴). */
  onTailnet: boolean;
  remote?: RemoteDto;
  /** 휴대폰용 주소를 여는 명령의 포트(지금 주소의 포트). */
  port: string;
}

export type Action =
  | { kind: 'link'; label: string; href: string }
  | { kind: 'copy'; label: string; value: string }
  | { kind: 'confirm'; label: string }
  | { kind: 'recheck' }
  | { kind: 'install' };

interface StepDef {
  /** 단계 표시 알약의 짧은 이름. */
  short: (c: StepCtx) => string;
  title: (c: StepCtx) => string;
  note: (c: StepCtx) => string;
  actions: (c: StepCtx) => Action[];
  /** 기계 판정. undefined = 확인할 수 없음(사람의 confirm으로 끝낸다). */
  auto?: (c: StepCtx) => boolean | undefined;
  /** 사람이 끝냈다고 누르는 버튼 글. */
  confirm?: 'install.step.installed' | 'install.step.opened';
}

const DOWNLOAD = 'https://tailscale.com/download';
/** 휴대폰에서 열면 바로 이 안내의 다음 단계로 오는 주소. */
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
    // 다른 기기는 지금 주소로 판정한다. 서버 PC에서는 다른 기기를 볼 수 없어 사람이 확인한다.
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

// 단계 id는 기기에 저장된 사람 확인의 열쇠라 이름(phone*)을 바꾸지 않는다: 뜻은 '다른 기기'.
const FLOWS: Record<Role, readonly StepId[]> = {
  server: ['pcTailscale', 'pcServe', 'phoneTailscale', 'phoneOpen'],
  remote: ['phoneTailscale', 'phoneOpen', 'install'],
};

/** 끝남: 기계가 알면 그 판정, 모르면 사람의 확인. */
const isDone = (id: StepId, c: StepCtx, confirmed: ReadonlySet<StepId>) => STEPS[id].auto?.(c) ?? confirmed.has(id);

export interface StepView {
  id: StepId;
  label: string;
  title: string;
  note: string;
  state: 'done' | 'current' | 'next';
  actions: Action[];
  /** 사람이 끝낼 수 있으면 그 버튼 글. */
  confirm?: string;
}

/** 기기의 단계를 화면 값으로(O(n), n ≤ 4): 지금 단계 = 끝나지 않은 첫 단계. 할 일은 지금 단계에만 만든다. */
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

/** 단계 → 연결 지도의 부분(UI-008). 한 부분에 여러 단계가 있으면 모두 끝나야 끝남. */
const PART: Record<StepId, keyof LinkMapParts> = {
  pcTailscale: 'pc',
  pcServe: 'link',
  phoneTailscale: 'phone',
  phoneOpen: 'link',
  install: 'app',
};
/** 단계 화면 값 → 지도 상태(O(n)): 지금 단계가 든 부분은 active, 모든 단계가 끝난 부분은 done. 흐름에 없는 부분은 휴대폰 흐름의 PC처럼 앞선 조건이라 done. */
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
