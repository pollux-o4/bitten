/**
 * 엔진·백업·템플릿이 준 상대 경로가 기준 폴더 안에 머무는지(경로 탈출 방지 규칙 정본).
 * 빈 문자열·절대 경로·역슬래시·NUL·빈 조각·'..' 조각은 거부한다. 시간 O(길이).
 */
export function isSafeRelativePath(path: string): boolean {
  if (!path || path.startsWith('/') || path.includes('\\') || path.includes('\0')) return false;
  return path.split('/').every((part) => part !== '' && part !== '..' && part !== '.');
}
