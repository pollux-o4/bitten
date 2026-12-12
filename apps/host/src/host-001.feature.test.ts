import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { engineSpecs } from './config.ts';
import { seedEngines } from './engine-seed.ts';
import { createFileStore, type Store } from './store.ts';

// HOST-001 동작 사례의 정본은 features/HOST-001.feature.
const feature = await loadFeature('apps/host/features/HOST-001.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('환경변수 엔진은 첫 실행에 한 번만 들어가고 이후엔 사용자 것이다', ({ Given, When, Then }) => {
    let store: Store;
    const specs = engineSpecs({ BITTEN_ENGINES: 'amd=http://127.0.0.1:8188' });
    const start = () => seedEngines(store, specs, () => 1);
    Given('BITTEN_ENGINES에 엔진 하나가 있고 저장소는 비어 있다', () => {
      store = createFileStore(mkdtempSync(join(tmpdir(), 'bitten-seed-')));
    });
    When('host가 시작하면', start);
    Then('그 엔진이 저장소에 들어간다', () => {
      expect(store.engines.get('amd')).toMatchObject({ label: 'AMD', url: 'http://127.0.0.1:8188' });
    });
    When('사용자가 그 엔진을 지우고 host가 다시 시작하면', () => {
      store.engines.remove('amd');
      start();
    });
    Then('그 엔진은 다시 들어가지 않는다', () => {
      expect(store.engines.get('amd')).toBeUndefined();
      store.close();
    });
  });
});
