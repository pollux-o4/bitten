import { type IconName, t } from '@bitten/ui';

/** WF-002: 목록에서 워크플로 종류를 이름으로 짐작해 아이콘·이름표를 붙인다(장식 단서, 원본 파일은 건드리지 않는다). */
const KINDS: readonly [RegExp, IconName, string][] = [
  [/swap/i, 'swap', t('workflow.kind.swap')],
  [/pose/i, 'person', t('workflow.kind.pose')],
  [/edit|inpaint/i, 'edit', t('workflow.kind.edit')],
  [/t2i|txt2img|text.?to/i, 'sparkles', t('workflow.kind.create')],
  [/cache|util|clear/i, 'settings', t('workflow.kind.tool')],
];

export function workflowKind(name: string): { icon: IconName; label: string } {
  const hit = KINDS.find(([re]) => re.test(name));
  return hit ? { icon: hit[1], label: hit[2] } : { icon: 'workflow', label: t('workflow.kind.default') };
}
