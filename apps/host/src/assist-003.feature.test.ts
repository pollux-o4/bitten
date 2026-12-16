import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { createAssistService } from './assist.ts';
import type { LlmFactory } from './assist-llm.ts';
import { createMemoryStore } from './store.ts';

// ASSIST-003 동작 사례의 정본은 features/ASSIST-003.feature. LLM은 가짜 포트(up 집합의 주소만 답한다).
const feature = await loadFeature('apps/host/features/ASSIST-003.feature');

function setup(...reachable: string[]) {
  const up = new Set(reachable);
  const store = createMemoryStore();
  const llm: LlmFactory = (conn) => ({
    models: async () => {
      if (!up.has(conn.url)) throw new Error('down');
      return ['m1'];
    },
    chat: async function* () {},
  });
  let n = 0;
  return {
    store,
    up,
    service: createAssistService({
      store,
      llm,
      now: () => ++n,
      readAsset: async () => undefined,
      memberAllowed: () => false,
    }),
  };
}
/** 거절 사유(오류 코드, 없으면 상태). */
const reason = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { status: number; code?: string }) => e.code ?? e.status,
  );

describeFeature(feature, ({ Scenario }) => {
  Scenario('닿는 연결만 저장하고 첫 연결은 쓰는 연결이 된다', ({ Given, When, Then }) => {
    const { service, up } = setup();
    let denied: unknown;
    Given('연결이 없다', () => expect(service.get().links).toEqual([]));
    When('닿지 않는 주소로 연결을 추가하면', async () => {
      denied = await reason(service.createLink({ url: 'http://a', key: 'sk-x' }));
    });
    Then('assist.unreachable로 거절되고 목록은 비어 있다', () => {
      expect([denied, service.get().links]).toEqual(['assist.unreachable', []]);
    });
    When('닿는 주소를 키와 함께 추가하면', async () => {
      up.add('http://a');
      await service.createLink({ url: 'http://a', key: 'sk-0123456789wxyz' });
    });
    Then('그 연결이 쓰는 연결이 되고 이름은 주소 호스트이며 키는 끝 4자 표시로만 보인다', () => {
      const s = service.get();
      expect(s.links).toEqual([{ id: s.activeId, name: 'a', url: 'http://a', keyHint: '••••wxyz' }]);
      expect(JSON.stringify(s)).not.toContain('sk-0123');
    });
  });

  Scenario('켜진 채 연결을 바꾸면 바꿀 연결을 다시 확인한다', ({ Given, When, Then }) => {
    const { service, up } = setup('http://a', 'http://b');
    let second = '';
    let denied: unknown;
    Given('연결 둘 중 첫째로 켜져 있다', async () => {
      await service.createLink({ url: 'http://a' });
      second = (await service.createLink({ url: 'http://b' })).id;
      await service.update({ enabled: true });
    });
    When('닿지 않는 둘째로 바꾸면', async () => {
      up.delete('http://b');
      denied = await reason(service.update({ activeId: second }));
    });
    Then('assist.unreachable로 거절된다', () => expect(denied).toBe('assist.unreachable'));
    When('없는 연결로 바꾸면', async () => {
      denied = await reason(service.update({ activeId: 'nope' }));
    });
    Then('assist.linkNotFound로 거절된다', () => expect(denied).toBe('assist.linkNotFound'));
  });

  Scenario('쓰는 연결을 고치면 다시 확인하고 지우면 도우미가 꺼진다', ({ Given, When, Then }) => {
    const { service } = setup('http://a');
    let id = '';
    let denied: unknown;
    Given('연결 하나로 켜져 있다', async () => {
      id = (await service.createLink({ url: 'http://a' })).id;
      await service.update({ enabled: true });
    });
    When('닿지 않는 주소로 고치면', async () => {
      denied = await reason(service.patchLink(id, { url: 'http://z' }));
    });
    Then('assist.unreachable로 거절된다', () => expect(denied).toBe('assist.unreachable'));
    When('그 연결을 지우면', () => service.removeLink(id));
    Then('도우미는 꺼지고 쓰는 연결과 목록이 비어 있다', () => {
      expect(service.get()).toEqual({ enabled: false, links: [] });
    });
  });

  Scenario('옛 한 벌 설정은 연결 하나로 옮겨진다', ({ Given, Then }) => {
    const { store, service } = setup();
    Given('옛 설정에 주소·키·모델이 켜진 채 저장돼 있다', () => {
      store.assist.save({ id: 'default', createdAt: 0, enabled: true, url: 'http://old', key: 'k', model: 'q' });
    });
    Then('읽으면 그 값이 쓰는 연결 하나로 보이고 켜짐은 유지된다', () => {
      const s = service.get();
      expect(s).toEqual({
        enabled: true,
        activeId: s.activeId,
        links: [{ id: s.activeId, name: 'old', url: 'http://old', model: 'q', keyHint: '••••' }],
      });
    });
  });
});
