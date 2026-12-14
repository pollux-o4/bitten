// 홈을 여는 이유(승격 직후 편집 열기·뷰어에서 넣기)는 한 번만 쓴다: 홈을 떠나면 버려, 홈 탭을 다시 누르면 평소 홈이 열린다.
export const keepIntent = <T>(view: string, intent: T | undefined): T | undefined =>
  view === 'home' ? intent : undefined;
