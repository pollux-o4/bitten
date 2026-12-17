// ADR-0022: 기기 기능 판별만 — api에 닿지 않아 참여자 묶음의 공용 뷰어도 쓸 수 있다.
export const canShareFiles = () =>
  typeof navigator !== 'undefined' &&
  typeof navigator.canShare === 'function' &&
  navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });
