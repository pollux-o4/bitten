import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { WorkflowOptionDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { draftOf, isDirty, type Reach, savedFields, withReach, withValue } from './lib/custom-draft';
import { filterSections, reachChoices, rowPreview, rowsReach, type SheetRow, sheetSections } from './lib/custom-sheet';
import { keepIntent } from './lib/home-intent';
import { groupsOf, withGroupReach } from './lib/option-groups';
import { homeLabels, keepTouched, nameOf, runFields, setupLabels } from './lib/options';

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

  /** "key:role=value" 목록 → 칸. node는 키의 앞부분. */
  const optionsFrom = (spec: string): WorkflowOptionDto[] =>
    list(spec).map((item) => {
      const [head = '', value = ''] = item.split('=');
      const [key = '', role = 'etc'] = head.split(':');
      const node = key.split('.')[0] ?? '';
      const input = key.slice(node.length + 1).replace(/#.*$/, '');
      const image = role === 'image';
      return {
        key,
        node,
        input,
        type: 'T',
        kind: image ? 'image' : 'text',
        value,
        role: (image ? 'etc' : role) as WorkflowOptionDto['role'],
      };
    });

  Scenario(
    '편집 목록은 홈에 보이는 칸을 맨 위 칸 묶음에 두고 나머지는 값 배치 묶음을 따른다',
    ({ Given, When, Then }) => {
      let options: WorkflowOptionDto[] = [];
      let exposed: string[] = [];
      let shown = '';
      Given('칸이 {string}이고 저장된 노출은 {string}다', (_, o: string, e: string) => {
        options = optionsFrom(o);
        exposed = list(e);
      });
      When('편집 목록을 만들면', () => {
        shown = sheetSections(options, exposed)
          .map((sec) => `${sec.key}=${sec.rows.map((r) => r.id).join(',')}`)
          .join(' | ');
      });
      Then('묶음별 줄은 {string}이다', (_, want: string) => expect(shown).toBe(want));
    },
  );

  ScenarioOutline('줄은 편집본의 지금 값과 범위를 보이고 이미지는 친구 범위를 막는다', ({ Given, When, Then }, ex) => {
    let rows: SheetRow[] = [];
    let draft = draftOf({ name: 'c', exposed: [] });
    let seen = { value: '', reach: '', member: '' };
    Given('칸이 {string}이고 편집본은 {string}이다', () => {
      rows = sheetSections(optionsFrom(ex['칸']), []).flatMap((s) => s.rows);
      for (const e of list(ex['편집'])) {
        const [head = '', value] = e.split('=');
        const [key = '', reach] = head.split(':');
        draft = value === undefined ? withReach(draft, key, reach as Reach) : withValue(draft, key, value);
      }
    });
    When('줄 {string}을 보면', () => {
      const picked = ex['줄'] === '*' ? rows : rows.filter((r) => r.id === ex['줄']);
      seen = {
        value: picked.length === 1 ? rowPreview(picked[0] as SheetRow, draft.values) : '',
        reach: rowsReach(draft, picked) ?? '-',
        member: reachChoices(picked).find((c) => c.value === 'member')?.disabled ? '막힘' : '됨',
      };
    });
    Then('지금 값은 {string}, 범위는 {string}, 친구 고르기는 {string}다', () =>
      expect(seen).toEqual({ value: ex['값'], reach: ex['범위'], member: ex['친구'] }),
    );
  });

  ScenarioOutline('편집 목록은 칸 이름·지금 값으로 찾는다', ({ Given, When, Then }, ex) => {
    let options: WorkflowOptionDto[] = [];
    let left: string[] = [];
    Given('칸이 {string}이다', (_, o: string) => {
      options = optionsFrom(o);
    });
    When('{string}로 거르면', () => {
      left = filterSections(sheetSections(options, []), ex['찾기']).flatMap((sec) => sec.rows.map((r) => r.id));
    });
    Then('남는 줄은 {string}이다', () => expect(left).toEqual(list(ex['남음'])));
  });

  Scenario('고정 칸 값을 고치면 저장 값에 들어가고 노출은 그대로다', ({ Given, When, Then, And }) => {
    const saved = { name: 'c', exposed: [] as string[], values: {} };
    let draft = draftOf(saved);
    let fields: ReturnType<typeof savedFields>;
    Given('편집본에서 고정 칸 {string}를 {string}로 고쳤다', (_, key: string, v: string) => {
      draft = withValue(draft, key, v);
    });
    When('저장 값을 만들면', () => {
      fields = savedFields(draft, ['25.s#/0/text']);
    });
    Then('저장 값은 {string}이고 노출은 {string}이다', (_, v: string, e: string) => {
      const [k = '', val = ''] = v.split('=');
      expect(fields?.values).toEqual({ [k]: val });
      expect(fields?.exposed).toEqual(list(e));
    });
    And('편집본은 고친 것이다', () => expect(isDirty(saved, draft)).toBe(true));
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

  ScenarioOutline(
    '이미지가 여럿이면 캐러셀 카드에 제 묶음 스위치가 붙고, 꺼지면 자리를 지킨 채 흐려진다',
    ({ Given, When, Then, And }, ex) => {
      const options: Pick<WorkflowOptionDto, 'key' | 'node' | 'kind' | 'value' | 'controls'>[] = [
        { key: '51.image', node: '51', kind: 'image', value: '' },
        { key: '61.image', node: '61', kind: 'image', value: '' },
        { key: 'group:4.on', node: 'group:4', kind: 'boolean', value: true, controls: ['61'] },
      ];
      let got = runFields(options, {});
      Given('홈 칸이 이미지 {string}·{string}와 {string}을 거느린 묶음 스위치 {string}이다', () => {});
      When('묶음 스위치를 {string}로 둔다', () => {
        got = runFields(options, { 'group:4.on': ex['스위치'] === '켬' });
      });
      Then('카드는 {string}이고 {string} 카드에 스위치가 붙는다', (_c, cards: string, withSwitch: string) => {
        expect(got.images.map((c) => c.option.key)).toEqual(list(cards));
        expect(got.images.find((c) => c.toggle)?.option.key).toBe(withSwitch);
        expect(got.rest).toEqual([]);
      });
      And('흐린 칸은 {string}이다', () => expect([...got.off]).toEqual(list(ex['흐린 칸'] ?? '')));
    },
  );
});
