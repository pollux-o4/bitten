import { describe, expect, it } from 'vitest';
import { loadTrust, saveTrust } from './share-reach';

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

describe('SHARE-002 믿음 수준 기억', () => {
  it('share_002_trust_remembered 고른 수준은 다시 열어도 남고, 모르는 값은 고르기 전으로', () => {
    const s = memory();
    expect(loadTrust(s)).toBeUndefined();
    saveTrust('stranger', s);
    expect(loadTrust(s)).toBe('stranger');
    saveTrust(undefined, s);
    expect(loadTrust(s)).toBeUndefined();
    s.setItem('bitten-share-trust', 'toString');
    expect(loadTrust(s)).toBeUndefined();
  });
});
