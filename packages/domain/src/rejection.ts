// 그래프 자체의 오류로 엔진이 프롬프트 제출을 거절한 경우.
export class PromptRejected extends Error {
  override readonly name = 'PromptRejected';
}
