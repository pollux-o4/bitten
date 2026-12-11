import { describe, expect, it } from 'vitest';
import { mapOf, type StepCtx, type StepId, stepsFor } from './steps';

const url = 'https://pc.example.ts.net';
const pc: StepCtx = { role: 'server', status: 'manual', onTailnet: false, port: '5310' };
const phone: StepCtx = {
  role: 'remote',
  status: 'insecure',
  onTailnet: false,
  port: '5310',
  remote: { tailscale: 'running', url },
};
const states = (c: StepCtx, done: StepId[] = []) => stepsFor(c, new Set(done)).map((s) => `${s.id}:${s.state}`);
const current = (c: StepCtx, done: StepId[] = []) => stepsFor(c, new Set(done)).find((s) => s.state === 'current');

describe('UI-008 단계별 설치 안내', () => {
  it('ui_008_first_unfinished_is_current: 끝나지 않은 첫 단계만 지금, 뒤는 다음', () => {
    expect(states({ ...pc, remote: { tailscale: 'running' } })).toEqual([
      'pcTailscale:done',
      'pcServe:current',
      'phoneTailscale:next',
      'phoneOpen:next',
    ]);
  });

  it('ui_008_machine_beats_human: 기계가 아니라고 하면 사람 확인으로 넘길 수 없다', () => {
    const c = { ...pc, remote: { tailscale: 'missing' as const } };
    expect(states(c, ['pcTailscale'])[0]).toBe('pcTailscale:current');
    expect(current(c)?.confirm).toBeUndefined();
  });

  it('ui_008_human_when_unknown: host가 답하지 않으면 사람이 끝낸다', () => {
    expect(current(pc)?.confirm).toBe('설치함');
    expect(states(pc, ['pcTailscale'])[1]).toBe('pcServe:current');
  });

  it('ui_008_command_uses_current_port: 명령은 지금 주소의 포트로 만든다(CFG-001)', () => {
    const copy = current({ ...pc, remote: { tailscale: 'running' } })?.actions.find((a) => a.kind === 'copy');
    expect(copy).toEqual({ kind: 'copy', label: '명령 복사', value: 'tailscale serve --bg 5310' });
  });

  it('ui_008_phone_reopen: 다른 기기(휴대폰·노트북)는 Tailscale 주소로 다시 열라 하고, 그 주소로 들어오면 설치만 남는다', () => {
    expect(current(phone, ['phoneTailscale'])?.actions).toEqual([
      { kind: 'link', label: '주소 열기', href: `${url}/#install` },
    ]);
    expect(states({ ...phone, onTailnet: true, status: 'ready' })).toEqual([
      'phoneTailscale:done',
      'phoneOpen:done',
      'install:current',
    ]);
    expect(current({ ...phone, onTailnet: true, status: 'ready' })?.actions).toEqual([{ kind: 'install' }]);
  });

  it('ui_008_all_done: 모두 끝나면 지금 단계가 없다', () => {
    expect(current({ ...phone, onTailnet: true, status: 'installed' })).toBeUndefined();
  });
});

describe('UI-008 연결 지도', () => {
  it('ui_008_map_follows_steps: 지금 단계의 부분만 active, 앞은 done, 뒤는 off', () => {
    const c = { ...pc, remote: { tailscale: 'running' as const } };
    expect(mapOf(stepsFor(c, new Set()), 'server')).toEqual({ pc: 'done', link: 'active', phone: 'off', app: 'off' });
    expect(mapOf(stepsFor({ ...c, remote: { tailscale: 'running', url } }, new Set()), 'server')).toEqual({
      pc: 'done',
      link: 'off', // 주소는 열렸지만 휴대폰에서 열기(같은 선)가 남음
      phone: 'active',
      app: 'off',
    });
    expect(mapOf(stepsFor({ ...phone, onTailnet: true, status: 'ready' }, new Set()), 'remote')).toEqual({
      pc: 'done',
      link: 'done',
      phone: 'done',
      app: 'active',
    });
  });
});
