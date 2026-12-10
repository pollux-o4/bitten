import { describe, expect, it } from 'vitest';
import { sameAddress } from './engine-identity.ts';

describe('host_004 같은 주소 판정', () => {
  it.each([
    ['http://localhost:8188/', 'http://127.0.0.1:8188'],
    ['http://[::1]:8188', 'http://127.0.0.1:8188///'],
    ['HTTP://Box.ts.net:8188', 'http://box.ts.net:8188'],
  ])('host_004_same_address %s = %s', (a, b) => {
    expect(sameAddress(a, [b])).toBe(true);
  });

  it('host_004_different_port_is_different_server', () => {
    expect(sameAddress('http://127.0.0.1:8188', ['http://127.0.0.1:8000'])).toBe(false);
  });
});
