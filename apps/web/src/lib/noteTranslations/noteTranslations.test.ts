import { describe, expect, it } from 'vitest';
import { hashNoteText, NOTE_TRANSLATIONS_KO, normalizeNoteText } from './index';
import officialHashes from './official-hashes.json';

describe('wf_002_note_translations_ssot', () => {
  it('normalizes CRLF and outer whitespace into a deterministic 16-char hex hash', () => {
    expect(normalizeNoteText('  Line 1\r\nLine 2  \n')).toBe('Line 1\nLine 2');
    expect(hashNoteText('  Line 1\r\nLine 2  \n')).toBe(hashNoteText('Line 1\nLine 2'));
    expect(hashNoteText('Line 1\nLine 2')).toMatch(/^[0-9a-f]{16}$/);
  });

  it('ratchet: all official template note hashes exist in NOTE_TRANSLATIONS_KO with no orphans or empty values', () => {
    const officialSet = new Set<string>(officialHashes);
    expect(officialHashes.filter((h) => !NOTE_TRANSLATIONS_KO[h]?.trim())).toEqual([]);
    for (const [key, value] of Object.entries(NOTE_TRANSLATIONS_KO)) {
      expect(key).toMatch(/^[0-9a-f]{16}$/);
      expect(value.trim().length).toBeGreaterThan(0);
      expect(officialSet.has(key)).toBe(true);
    }
  });
});
