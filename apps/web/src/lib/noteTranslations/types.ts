import type { Locale } from '@bitten/ui';

export interface NoteTranslator {
  translate(raw: string, lang: Locale): string;
}

const FNV_OFFSET_64 = 0xcbf29ce484222325n;
const FNV_PRIME_64 = 0x100000001b3n;
const MASK_64 = 0xffffffffffffffffn;
const encoder = new TextEncoder();

export function normalizeNoteText(raw: string): string {
  return raw.replace(/\r\n?/g, '\n').trim();
}

export function hashNoteText(raw: string): string {
  const bytes = encoder.encode(normalizeNoteText(raw));
  let hash = FNV_OFFSET_64;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME_64) & MASK_64;
  }
  return hash.toString(16).padStart(16, '0');
}
