import { describe, expect, it } from 'vitest';
import { createSearch, type Searchable, useSettingsSearch } from './settings-search';

const items: Searchable<string>[] = [
  { id: 'engine', title: '엔진 설정', extra: ['ComfyUI', '경로'] },
  { id: 'share', title: '공유 방', extra: ['초대', 'Tailscale'] },
  { id: 'assist', title: '도우미 엔진', extra: ['LLM', '프롬프트'] },
];

describe('ui_002_settings_search', () => {
  it('ui_002_createSearch_ranks_prefix_contains_extra_and_korean_initials', () => {
    const find = createSearch(items);

    // Empty / whitespace query returns empty
    expect(find('')).toEqual([]);
    expect(find('   ,  ')).toEqual([]);

    // Prefix match ranks ahead of substring match
    expect(find('엔진')).toEqual(['engine', 'assist']);

    // Extra field match
    expect(find('tailscale')).toEqual(['share']);

    // Multi-word AND query
    expect(find('엔진 llm')).toEqual(['assist']);
    expect(find('엔진 없는단어')).toEqual([]);

    // Korean initial consonant (초성) search
    expect(find('ㅇㅈ')).toEqual(['engine', 'assist']);
    expect(find('ㄱㅇ')).toEqual(['share']);
    expect(find('ㅍㄹㅍㅌ')).toEqual(['assist']);
  });

  it('ui_002_useSettingsSearch_reacts_to_query', () => {
    const s = useSettingsSearch(() => items);
    expect(s.searching.value).toBe(false);
    expect(s.hits.value).toEqual([]);

    s.query.value = '공유';
    expect(s.searching.value).toBe(true);
    expect(s.hits.value).toEqual(['share']);
  });
});
