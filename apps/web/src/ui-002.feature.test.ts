import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { ref } from 'vue';
import { createGuide } from './lib/install/guide';

// UI-002 사례의 정본은 features/UI-002.feature.
const feature = await loadFeature('apps/web/features/UI-002.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('개발용 앱에서 상단 안내를 끄고 다시 켠다', ({ Given, When, Then }) => {
    const guide = createGuide({ auto: ref(true), rest: ref(''), onDismiss: () => {} });
    Given('상단 설치 안내가 떠 있다', () => expect(guide.shown.value).toBe(true));
    When('개발용 패널에서 안내를 끄면', () => {
      guide.muted.value = true;
    });
    Then('안내는 사라지고 다시 켜면 또 뜬다', () => {
      expect(guide.shown.value).toBe(false);
      guide.muted.value = false;
      expect(guide.shown.value).toBe(true);
    });
  });
});
