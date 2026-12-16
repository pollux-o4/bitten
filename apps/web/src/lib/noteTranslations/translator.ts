import type { Locale } from '@bitten/ui';
import { hashNoteText, type NoteTranslator } from './types';

/** Null Object: 번역 없이 원문을 그대로 반환한다. */
export class IdentityNoteTranslator implements NoteTranslator {
  translate(raw: string, _lang: Locale): string {
    return raw;
  }
}

const CACHE_LIMIT = 1024;

/** Strategy: 단일 사전에서 정규화 해시로 O(1) 조회하고 결과를 bounded 메모이제이션한다. */
export class DictionaryNoteTranslator implements NoteTranslator {
  private readonly cache = new Map<string, string>();

  constructor(private readonly dict: Readonly<Record<string, string>>) {}

  translate(raw: string, _lang: Locale): string {
    const cached = this.cache.get(raw);
    if (cached !== undefined) return cached;
    const translated = this.dict[hashNoteText(raw)];
    const result = translated !== undefined && translated.length > 0 ? translated : raw;
    if (this.cache.size >= CACHE_LIMIT) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(raw, result);
    return result;
  }
}

/** Registry/Router Strategy (OCP): 언어별 번역 전략에 위임하고 미등록 언어는 fallback을 쓴다. */
export class LocaleNoteTranslator implements NoteTranslator {
  constructor(
    private readonly strategies: Readonly<Partial<Record<Locale, NoteTranslator>>>,
    private readonly fallback: NoteTranslator = new IdentityNoteTranslator(),
  ) {}

  translate(raw: string, lang: Locale): string {
    return (this.strategies[lang] ?? this.fallback).translate(raw, lang);
  }
}
