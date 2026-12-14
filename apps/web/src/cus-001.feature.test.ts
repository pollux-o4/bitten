import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { promptOverridden, type WorkflowOptionDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { draftOf, isDirty, type Reach, savedFields, withReach } from './lib/custom-draft';
import { keepIntent } from './lib/home-intent';
import { groupsOf, suggestedGroups, withGroupReach } from './lib/option-groups';
import { homeLabels, keepTouched, nameOf, setupLabels } from './lib/options';
import { keyFirst } from './lib/workflowSections';

// CUS-001 편집 시트 규칙의 정본은 features/CUS-001.feature.
const feature = await loadFeature('apps/web/features/CUS-001.feature');
const list = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/** "p" → 나, "p:member" → 친구. 같은 키를 다시 주면 뒤의 것으로 바뀐다(편집 순서 그대로). */
const draftWith = (name: string, spec: string) =>
  list(spec).reduce(
    (d, item) => {
      const [key = '', reach = 'owner'] = item.split(':');
      return withReach(d, key, reach as Reach);
    },
    draftOf({ name, exposed: [] }),
  );

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('겹치는 칸 이름은 겹치지 않을 때까지만 자세히 쓴다', ({ Given, When, Then }, ex) => {
    let options: { key: string; node: string; input: string; type: string }[] = [];
    let names: string[] = [];
    Given('워크플로 칸이 {string}이다', () => {
      options = list(ex['칸들']).map((c, i) => {
        const [node = '', input = '', type = ''] = c.split(':');
        return { key: String(i), node, input, type };
      });
    });
    When('{string} 이름을 정하면', () => {
      const labels = (ex['화면'] === '홈' ? homeLabels : setupLabels)(options);
      names = options.map((o) => labels[o.key] ?? '');
    });
    Then('이름은 {string}이다', () => expect(names).toEqual(list(ex['이름들'])));
  });

  ScenarioOutline('고친 게 있을 때만 닫기 전에 버릴지 묻는다', ({ Given, When, Then }, ex) => {
    const custom = { name: 'a', exposed: ['p'], memberExposed: [] };
    let asks = false;
    Given('커스텀 {string}가 칸 {string}만 노출한다', () => {});
    When('이름을 {string}으로, 노출을 {string}로 두고 닫으면', () => {
      asks = isDirty(custom, draftWith(ex['이름'] ?? '', ex['노출'] ?? ''));
    });
    Then('버릴지 묻는다: {string}', () => expect(asks).toBe(ex['묻기'] === '예'));
  });

  Scenario('저장은 이름을 다듬고 노출을 그래프 순서로 둔다', ({ Given, When, Then }) => {
    let order: string[] = [];
    let saved: ReturnType<typeof savedFields>;
    Given('그래프 칸 순서가 {string}이다', (_, o: string) => {
      order = list(o);
    });
    When('이름 {string}과 노출 {string}로 저장하면', (_, name: string, keys: string) => {
      saved = savedFields(draftWith(name, keys), order);
    });
    Then('저장 값은 이름 {string}, 노출 {string}이다', (_, name: string, keys: string) =>
      expect(saved).toMatchObject({ name, exposed: list(keys) }),
    );
  });

  ScenarioOutline('칸마다 누가 바꾸는지 고르면 친구 칸은 늘 내 칸 안에 있다', ({ Given, When, Then }, ex) => {
    let order: string[] = [];
    let saved: ReturnType<typeof savedFields>;
    Given('그래프 칸 순서가 {string}이다', (_, o: string) => {
      order = list(o);
    });
    When('칸 범위를 {string}로 저장하면', () => {
      saved = savedFields(draftWith('a', ex['범위'] ?? ''), order);
    });
    Then('내 칸은 {string}, 친구 칸은 {string}이다', () =>
      expect(saved).toMatchObject({ exposed: list(ex['내 칸'] ?? ''), memberExposed: list(ex['친구 칸'] ?? '') }),
    );
  });

  Scenario('이름이 비면 저장하지 않는다', ({ When, Then }) => {
    let saved: ReturnType<typeof savedFields>;
    When('이름 {string}과 노출 {string}로 저장하면', (_, name: string, keys: string) => {
      saved = savedFields(draftWith(name, keys), list(keys));
    });
    Then('저장하지 않는다', () => expect(saved).toBeUndefined());
  });

  ScenarioOutline('홈을 여는 이유는 홈을 떠나면 버린다', ({ Given, When, Then }, ex) => {
    const intent = { kind: 'custom', custom: 'c1' };
    let kept: typeof intent | undefined;
    Given('승격 직후 홈이 커스텀 편집을 연다', () => {});
    When('{string}으로 가면', () => {
      kept = keepIntent(ex['화면'], intent);
    });
    Then('편집 열기가 {string}', () => expect(kept).toEqual(ex['남음'] === '남는다' ? intent : undefined));
  });

  Scenario('편집 목록은 자주 바꾸는 칸을 먼저 둔다', ({ Given, When, Then }) => {
    let roles: Array<{ key: string; role: WorkflowOptionDto['role'] }> = [];
    let shown: string[] = [];
    Given('칸 역할이 그래프 순서로 {string}이다', (_, s: string) => {
      roles = list(s).map((x) => {
        const [key = '', role] = x.split(':');
        return { key, role: role as WorkflowOptionDto['role'] };
      });
    });
    When('편집 목록을 만들면', () => {
      shown = keyFirst(roles).map((o) => o.key);
    });
    Then('칸 순서는 {string}이다', (_, s: string) => expect(shown).toEqual(list(s)));
  });

  ScenarioOutline('객체 안 칸은 원소 하나가 한 줄로 묶이고 글 칸만 함께 열린다', ({ Given, When, Then }, ex) => {
    let opts: Array<{ key: string; kind: WorkflowOptionDto['kind']; role: WorkflowOptionDto['role']; value: unknown }> =
      [];
    let open: string[] = [];
    Given('칸이 {string}이다', () => {
      opts = list(ex['칸'] ?? '').map((key) => ({
        key,
        kind: key.endsWith('/x') ? 'number' : 'text',
        role: 'etc',
        value: key.endsWith('/type') ? 'text' : key,
      }));
    });
    When('묶음 {string}을 {string}로 고르면', () => {
      const g = groupsOf(opts).find((x) => x.id === ex['묶음']);
      if (!g) throw new Error('no group');
      const d = withGroupReach(draftWith('a', ''), g, ex['범위'] as Reach);
      open = [...d.reach.keys()];
    });
    Then('열린 칸은 {string}이다', () => expect(open).toEqual(list(ex['열림'] ?? '')));
  });

  ScenarioOutline('고정 글이 프롬프트보다 그림을 더 정하면 상태를 알린다', ({ Given, When, Then }, ex) => {
    let opts: WorkflowOptionDto[] = [];
    let got = false;
    Given('칸이 {string}이고 프롬프트 역할은 {string}이다', (_, s: string, roles: string) => {
      const prompt = new Set(list(roles));
      opts = list(s).map((x) => {
        const [key = '', value = ''] = x.split('=');
        return { key, kind: 'text', value, ...(prompt.has(key) ? { role: 'prompt' } : {}) } as WorkflowOptionDto;
      });
    });
    When('바꿀 칸이 {string}이면', () => {
      got = promptOverridden(opts, list(ex['바꿀 칸'] ?? ''));
    });
    Then('고정 글 상태는 {string}이다', () => expect(got).toBe(ex['상태'] === '알림'));
  });
  ScenarioOutline(
    '친구 프롬프트보다 결과를 정하는 고정 글이 있으면 같이 열자고 권한다',
    ({ Given, When, Then }, ex) => {
      let groups: ReturnType<typeof groupsOf> = [];
      let got: string[] = [];
      Given('칸 역할이 {string}이다', (_, s: string) => {
        groups = groupsOf(
          list(s).map((x) => {
            const [key = '', role] = x.split(':');
            return { key, kind: 'text' as const, role: role as WorkflowOptionDto['role'], value: 'v' };
          }),
        );
      });
      When('범위가 {string}이면', () => {
        const d = list(ex['범위'] ?? '').reduce(
          (acc, x) => {
            const [key = '', r] = x.split(':');
            return withReach(acc, key, r as Reach);
          },
          draftWith('a', ''),
        );
        got = suggestedGroups(d, groups).map((g) => g.id);
      });
      Then('권하는 묶음은 {string}이다', () => expect(got).toEqual(list(ex['권함'] ?? '')));
    },
  );

  ScenarioOutline('실행 칸에 친 값은 목록이 새로 와도 남는다', ({ Given, When, Then }, ex) => {
    let current: Record<string, unknown> = { '5.text': '기본' };
    const touched = new Set<string>();
    let got: Record<string, unknown> = {};
    Given('실행 칸 {string}을 {string}으로 고쳤다', () => {
      const key = ex['칸'] === '없음' ? '9.gone' : ex['칸'];
      touched.add(key);
      current = { ...current, [key]: ex['친 값'] };
    });
    When('커스텀 목록이 새로 와서 칸을 다시 채운다', () => {
      got = keepTouched({ '5.text': '기본' }, current, touched);
    });
    Then('{string}의 값은 {string}이다', () => {
      expect(got['5.text']).toBe(ex['남는 값']);
      expect(Object.keys(got)).toEqual(['5.text']);
    });
  });

  ScenarioOutline(
    '칸 이름은 엔진이 준 이름, 없으면 bitten 이름, 그것도 없으면 원래 이름이다',
    ({ Given, Then }, ex) => {
      let name = '';
      Given('입력이 {string}이고 엔진 이름이 {string}이다', () => {
        name = nameOf({ input: ex['입력'] ?? '', ...(ex['엔진'] ? { label: ex['엔진'] } : {}) });
      });
      Then('칸 이름은 {string}이다', () => expect(name).toBe(ex['이름']));
    },
  );
});
