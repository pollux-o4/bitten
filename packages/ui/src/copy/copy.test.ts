import { describe, expect, it } from 'vitest';
import { ko, t } from './index';

describe('copy SSoT', () => {
  it('gal_001_interpolates_placeholders_and_plain_keys', () => {
    expect(t('gallery.title.default')).toBe('갤러리');
    expect(t('gallery.count.label', { count: 12 })).toBe('12장');
    expect(t('gallery.trash.retention', { days: 30 })).toBe('30일이 지나면 자동으로 지워져요');
    expect(t('gallery.select.count', { count: 3 })).toBe('3장 선택');
  });


  it('gal_001_enforces_three_part_key_format', () => {
    const keyPattern = /^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/;
    for (const key of Object.keys(ko)) {
      expect(key).toMatch(keyPattern);
    }
  });
});
