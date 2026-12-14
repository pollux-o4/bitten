// SHARE-001: 참여자가 바꿀 칸 = 방장이 홈에 고른 칸(exposed) 중 안전한 것. CUS-001: 처음엔 주 프롬프트 한 칸.
import { expect, it } from 'vitest';
import { mainPromptKeys, memberEditable } from './share.ts';
import type { WorkflowOption } from './workflow.ts';

const opt = (key: string, role: WorkflowOption['role'], kind: WorkflowOption['kind'] = 'text'): WorkflowOption => ({
  key,
  node: key.split('.')[0] ?? '',
  input: 'x',
  kind,
  value: '',
  role,
});
const OPTIONS = [
  opt('6.text', 'prompt'),
  opt('7.text', 'negative'),
  opt('3.seed', 'seed', 'number'),
  opt('4.ckpt', 'model'),
  opt('10.image', 'image', 'image'),
];

it.each([
  { exposed: [], want: [] },
  { exposed: ['6.text', '7.text', '3.seed'], want: ['6.text', '7.text', '3.seed'] },
  { exposed: ['6.text', '4.ckpt'], want: ['6.text'] },
])('share_001_member_editable_equals_owner_home_fields $exposed', ({ exposed, want }) => {
  expect(memberEditable(OPTIONS, exposed).map((o) => o.key)).toEqual(want);
});

it('cus_001_new_custom_exposes_main_prompt_only', () => {
  const opts = [
    { ...opt('6.text', 'prompt'), value: 'bad' },
    { ...opt('9.text', 'prompt'), value: 'a long main prompt' },
    opt('3.seed', 'seed', 'number'),
  ];
  expect(mainPromptKeys(opts)).toEqual(['9.text']);
  expect(mainPromptKeys([opt('3.seed', 'seed', 'number')])).toEqual([]);
});
