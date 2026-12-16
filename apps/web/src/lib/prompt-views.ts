import type { AssetDto } from '@bitten/contracts';

/** GEN-001 뷰어 프롬프트 보기: 요청은 늘, 실제 들어간 글은 다를 때만. 하나면 고르기 없이 그 글. */
export type PromptView = 'asked' | 'used';

export function promptViews(a: Pick<AssetDto, 'prompt' | 'usedPrompt'>): { value: PromptView; text: string }[] {
  const used = a.usedPrompt?.trim();
  const asked = { value: 'asked' as const, text: a.prompt };
  return used && used !== a.prompt.trim() ? [asked, { value: 'used', text: used }] : [asked];
}
