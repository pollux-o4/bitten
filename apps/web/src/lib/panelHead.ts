// WF-002: 실행 값 패널 머리에 무엇을 보일지의 단일 원본. 화면은 이 목록만 보고 그린다.
export type HeadPart = 'title' | 'nav' | 'fold' | 'status' | 'go';

/**
 * 떠 있는 패널: 접기 단추가 있고, 접으면 제목과 펼치기만 남긴다(실행 줄·노드 이동까지 모두 접힘).
 * 시트: 손잡이가 접기 역할이라 접기 단추가 없고, 살짝 멈춤에서도 실행 줄은 닿게 남긴다. O(1).
 */
export function headParts(floating: boolean, folded: boolean, defaults = false): ReadonlySet<HeadPart> {
  // 편집 중(기본값)에는 실행 상태·실행 줄을 내린다.
  const run: HeadPart[] = defaults ? [] : ['status', 'go'];
  if (!floating) return new Set<HeadPart>(['title', 'nav', ...run]);
  return new Set<HeadPart>(folded ? ['title', 'fold'] : ['title', 'nav', 'fold', ...run]);
}
