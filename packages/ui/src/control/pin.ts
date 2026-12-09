/** PIN 패드 입력을 순수 함수로 처리한다. 숫자 외·길이 초과 입력을 무시하고, 길이를 채우면 completed를 true로 반환한다. */
export function appendPinDigit(current: string, digit: string, length: 4 | 6): { value: string; completed: boolean } {
  const clean = current.replace(/\D/g, '');
  if (!/^\d$/.test(digit) || clean.length >= length) {
    return { value: clean, completed: false };
  }
  const next = clean + digit;
  return { value: next, completed: next.length === length };
}

export function removePinDigit(current: string): string {
  const clean = current.replace(/\D/g, '');
  return clean.slice(0, -1);
}
