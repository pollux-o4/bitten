// CUS-001: 홈에 처음 올릴 때는 주 프롬프트 한 칸. 친구 칸 규칙은 features/SHARE-001.feature.
import { expect, it } from 'vitest';
import { mainPromptKeys } from './share.ts';
import type { WorkflowOption } from './workflow.ts';

const opt = (key: string, role: WorkflowOption['role'], kind: WorkflowOption['kind'] = 'text'): WorkflowOption => ({
  key,
  node: key.split('.')[0] ?? '',
  input: 'x',
  kind,
  value: '',
  role,
});
it('cus_001_new_custom_exposes_main_prompt_only', () => {
  const opts = [
    { ...opt('6.text', 'prompt'), value: 'bad' },
    { ...opt('9.text', 'prompt'), value: 'a long main prompt' },
    { ...opt('25.s#/0/text', 'prompt'), value: 'an even longer box caption inside an object' },
    opt('3.seed', 'seed', 'number'),
  ];
  expect(mainPromptKeys(opts)).toEqual(['9.text']);
  expect(mainPromptKeys([opt('3.seed', 'seed', 'number')])).toEqual([]);
});
