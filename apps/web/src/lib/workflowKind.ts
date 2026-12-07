import type { IconName } from '@bitten/ui';

/** WF-002: 목록에서 워크플로 종류를 이름으로 짐작해 아이콘·이름표를 붙인다(장식 단서, 원본 파일은 건드리지 않는다). */
const KINDS: readonly [RegExp, IconName, string][] = [
  [/swap/i, 'swap', '교체'],
  [/pose/i, 'person', '포즈'],
  [/edit|inpaint/i, 'edit', '편집'],
  [/t2i|txt2img|text.?to/i, 'sparkles', '생성'],
  [/cache|util|clear/i, 'settings', '도구'],
];

export function workflowKind(name: string): { icon: IconName; label: string } {
  const hit = KINDS.find(([re]) => re.test(name));
  return hit ? { icon: hit[1], label: hit[2] } : { icon: 'workflow', label: '워크플로' };
}
