import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { createGuestNode, type GuestNode } from './guest-node.ts';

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
});
