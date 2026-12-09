import { describe, expect, it } from 'vitest';
import { appendPinDigit, removePinDigit } from './pin';

describe('BPinPad', () => {
  it('숫자 외 입력은 무시한다', () => {
    expect(appendPinDigit('12', 'a', 4)).toEqual({ value: '12', completed: false });
    expect(appendPinDigit('12', '-', 4)).toEqual({ value: '12', completed: false });
  });

  it('길이를 초과하는 입력은 무시한다', () => {
    expect(appendPinDigit('1234', '5', 4)).toEqual({ value: '1234', completed: false });
    expect(appendPinDigit('123456', '7', 6)).toEqual({ value: '123456', completed: false });
  });

  it('길이를 채우면 completed가 true가 된다', () => {
    expect(appendPinDigit('123', '4', 4)).toEqual({ value: '1234', completed: true });
    expect(appendPinDigit('12345', '6', 6)).toEqual({ value: '123456', completed: true });
    expect(removePinDigit('1234')).toBe('123');
  });
});
