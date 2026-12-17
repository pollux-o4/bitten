import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { nextTick, ref } from 'vue';
import { keptBytes } from './lib/kept-bytes';
import { usePhotoList } from './lib/photo-list';
import type { Photo, PhotoSource } from './lib/photo-source';

// UI-012 다시 온 사진 목록 사례의 정본은 features/UI-012-revisit.feature.
const feature = await loadFeature('apps/web/features/UI-012-revisit.feature');
const photo = (id: string): Photo => ({ id, createdAt: 0, alt: '' });
const flush = () => new Promise((r) => setTimeout(r));

describeFeature(feature, ({ Scenario }) => {
  Scenario('ui_012_revisit_stale 새 사진이 들어도 보이던 목록은 그대로 두고 새 것만 푼다', ({ Given, When, Then }) => {
    const opened: string[] = [];
    const mine = (ids: string[]): PhotoSource => ({
      scope: 'mine',
      key: ids.join(),
      list: async () => ids.map(photo),
      src: (p) => {
        opened.push(p.id);
        return `u:${p.id}`;
      },
    });
    const source = ref(mine(['a', 'b']));
    let list!: ReturnType<typeof usePhotoList>;
    const phases: string[] = [];
    Given('사진 두 장을 다 푼 내 목록', async () => {
      list = usePhotoList(source);
      await flush();
      expect(list.phase.value).toBe('ready');
    });
    When('새 결과가 들어 목록을 다시 부르면', async () => {
      source.value = mine(['c', 'a', 'b']);
      await nextTick();
      phases.push(list.phase.value);
      await flush();
    });
    Then('다시 부르는 동안에도 불러오는 중으로 돌아가지 않고 새 사진 하나만 푼다', () => {
      expect(phases).toEqual(['ready']);
      expect(opened).toEqual(['a', 'b', 'c']);
      expect(list.srcs.value).toEqual({ a: 'u:a', b: 'u:b', c: 'u:c' });
    });
  });

  Scenario('ui_012_revisit_kept 한 번 받은 봉인 바이트는 다시 받지 않는다', ({ Given, When, Then }) => {
    let calls = 0;
    const fetch = async () => {
      calls += 1;
      return new Uint8Array([1]);
    };
    Given('봉인 바이트를 한 번 받은 기기', async () => {
      await keptBytes('a:x', fetch);
    });
    When('같은 사진을 다시 열면', async () => {
      expect(await keptBytes('a:x', fetch)).toEqual(new Uint8Array([1]));
    });
    Then('망을 다시 타지 않는다', () => expect(calls).toBe(1));
  });
});
