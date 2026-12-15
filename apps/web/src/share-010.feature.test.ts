import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { commentText, messageText, type Text } from '@bitten/contracts';
import { expect } from 'vitest';
import { placeItem, placeOf } from './lib/circle';

// SHARE-010·011의 web 쪽 정본은 features/SHARE-010.feature. 판정은 contracts 함수 하나(host와 같다).
const feature = await loadFeature('apps/web/features/SHARE-010.feature');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline(
    'share_010_text_rule 댓글·메시지는 앞뒤 공백을 빼고 길이를 사람이 보는 글자로 잰다',
    ({ Given, Then }, ex) => {
      let got: Text;
      Given('<종류> 글 "<글>"을 <반복>번 이어 쓴다', () => {
        const raw = ` ${String(ex['글']).repeat(Number(ex['반복']))} `;
        got = (ex['종류'] === '댓글' ? commentText : messageText)(raw);
      });
      Then('판정은 "<판정>"이다', () => {
        expect('ok' in got ? 'ok' : got.rejected).toBe(ex['판정']);
      });
    },
  );

  Scenario('share_010_place 피드 안 자리는 갤러리 항목 주소 하나로 오간다', ({ Then, And }) => {
    const items = ['@a1', 'dm', 'dm/a1', 'stack-3'];
    Then('주소 "@a1"은 프로필, "dm"은 대화 목록, "dm/a1"은 대화, "stack-3"은 피드다', () => {
      expect(items.map((i) => placeOf(i).kind)).toEqual(['profile', 'inbox', 'chat', 'feed']);
    });
    And('각 자리를 주소로 되돌리면 처음 주소와 같다', () => {
      expect(items.slice(0, 3).map((i) => placeItem(placeOf(i)))).toEqual(items.slice(0, 3));
    });
  });
});
