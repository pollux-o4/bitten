import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { createGuestNode, type GuestNode, guestHostname, guestLauncherFromEnv } from './guest-node.ts';

// SHARE-002 보호 모드 사례의 정본은 features/SHARE-002.feature.
const feature = await loadFeature('apps/host/features/SHARE-002.feature');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let node: GuestNode;
  let exit: () => void = () => {};
  let announce: (url: string) => void = () => {};
  const ready = (v: string) => {
    node = createGuestNode(
      v === '준비됨'
        ? () => ({
            onReady: (cb) => {
              announce = cb;
            },
            onExit: (cb) => {
              exit = cb;
            },
            stop: () => {},
          })
        : undefined,
    );
  };
  const request = (v: string) => {
    try {
      node.set(v === '켠다');
    } catch {}
  };

  ScenarioOutline('주인이 보호 모드를 켜고 끈다', ({ Given, When, Then }, ex) => {
    Given('게스트 노드가 "<준비>" 상태다', () => ready(ex.준비));
    When('주인이 보호 모드를 "<요청>"', () => request(ex.요청));
    Then('보호 모드 상태는 "<상태>"다', () => expect(node.state().state).toBe(ex.상태));
  });

  Scenario('노드가 스스로 멈추면 멈춤으로 보인다', ({ Given, When, And, Then }) => {
    Given('게스트 노드가 "준비됨" 상태다', () => ready('준비됨'));
    When('주인이 보호 모드를 "켠다"', () => request('켠다'));
    And('노드 프로세스가 끝나면', () => exit());
    Then('보호 모드 상태는 "stopped"다', () => expect(node.state()).toEqual({ state: 'stopped' }));
  });

  Scenario('노드가 친구용 주소를 알리기 전까지는 연결 중이다', ({ Given, When, Then }) => {
    Given('게스트 노드가 "준비됨" 상태다', () => ready('준비됨'));
    When('주인이 보호 모드를 "켠다"', () => request('켠다'));
    Then('보호 모드 상태는 "starting"다', () => expect(node.state()).toEqual({ state: 'starting' }));
    When('노드가 {string} 주소를 알리면', (_, u: string) => announce(u));
    Then('보호 모드 상태는 "on"이고 주소는 {string}다', (_, u: string) =>
      expect(node.state()).toEqual({ state: 'on', url: u }),
    );
  });

  ScenarioOutline('실행 파일·인증 키·참가자 화면 묶음이 모두 있어야 준비된다', ({ Given, Then }, ex) => {
    let env: NodeJS.ProcessEnv = {};
    Given('환경 값 "<빠진 값>"이 비어 있다', () => {
      env = { BITTEN_GUEST_NODE_BIN: '/bin/x', BITTEN_GUEST_AUTHKEY: 'k', BITTEN_GUEST_WEB_DIR: '/w' };
      delete env[ex['빠진 값'] as string];
    });
    Then('게스트 노드 실행기는 "<준비>"이다', () => {
      const launcher = guestLauncherFromEnv(env, '/data', () => 'http://127.0.0.1:1');
      expect(launcher ? '준비됨' : '준비 안 됨').toBe(ex.준비);
    });
  });

  ScenarioOutline('게스트 노드 이름은 이 PC 이름을 tailnet 규칙에 맞춘 것이다', ({ When, Then }, ex) => {
    let got = '';
    When('PC 이름이 "<PC 이름>"이면', () => {
      got = guestHostname(ex['PC 이름'] as string);
    });
    Then('게스트 노드 이름은 "<노드 이름>"이다', () => expect(got).toBe(ex['노드 이름']));
  });
});
