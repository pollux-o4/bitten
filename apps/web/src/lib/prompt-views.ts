import type { AssetDto } from '@bitten/contracts';

/** GEN-001 뷰어 프롬프트 보기. 실제 글이 요청과 다른지는 기록할 때 host가 정한다(usedPromptOf) — 여기선 있으면 보인다. */
export type PromptView = 'asked' | 'used';

export const promptViews = (a: Pick<AssetDto, 'prompt' | 'usedPrompt'>): { value: PromptView; text: string }[] =>
  a.usedPrompt
    ? [
        { value: 'asked', text: a.prompt },
        { value: 'used', text: a.usedPrompt },
      ]
    : [{ value: 'asked', text: a.prompt }];
