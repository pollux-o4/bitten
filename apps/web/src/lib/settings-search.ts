// UI-002: 한글 초성 검색 지원.
import { computed, ref } from 'vue';

export interface Searchable<Id> {
  id: Id;
  title: string;
  extra: readonly string[];
}

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const SYLLABLE_FIRST = 0xac00;
const SYLLABLE_LAST = 0xd7a3;
const PER_INITIAL = 588; // 중성 21 × 종성 28
const ONLY_INITIALS = new RegExp(`^[${INITIALS}]+$`);

// NFKC가 호환 자모도 바꾸므로 양쪽 모두 접은 뒤 비교한다.
const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const initials = (s: string) =>
  Array.from(s, (ch) => {
    const c = ch.codePointAt(0) ?? 0;
    return c >= SYLLABLE_FIRST && c <= SYLLABLE_LAST ? INITIALS[Math.floor((c - SYLLABLE_FIRST) / PER_INITIAL)] : ch;
  }).join('');

type Word = { ko: boolean; w: string };
type Folded = { title: string; rest: string; titleKo: string; restKo: string };

// 초성 여부는 fold 전에 판별한다.
const parse = (query: string): Word[] =>
  query
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((w) => ({ ko: ONLY_INITIALS.test(w), w: fold(w) }));

function rankOf(r: Folded, words: readonly Word[]): number {
  let rank = 0;
  for (const { ko, w } of words) {
    const [title, rest] = ko ? [r.titleKo, r.restKo] : [r.title, r.rest];
    const here = title.startsWith(w) ? 0 : title.includes(w) ? 1 : rest.includes(w) ? 2 : -1;
    if (here < 0) return -1;
    rank = Math.max(rank, here);
  }
  return rank;
}

export function createSearch<Id>(items: readonly Searchable<Id>[]): (query: string) => Id[] {
  const rows = items.map((item, at) => {
    const title = fold(item.title);
    const rest = fold(item.extra.join('|'));
    return { id: item.id, at, title, rest, titleKo: fold(initials(title)), restKo: fold(initials(rest)) };
  });
  return (query) => {
    const words = parse(query);
    if (!words.length) return [];
    const ranked: { id: Id; at: number; rank: number }[] = [];
    for (const r of rows) {
      const rank = rankOf(r, words);
      if (rank >= 0) ranked.push({ id: r.id, at: r.at, rank });
    }
    return ranked.sort((a, b) => a.rank - b.rank || a.at - b.at).map((r) => r.id);
  };
}

export function useSettingsSearch<Id>(items: () => readonly Searchable<Id>[]) {
  const query = ref('');
  const find = computed(() => createSearch(items()));
  const searching = computed(() => !!query.value.trim());
  const hits = computed(() => (searching.value ? find.value(query.value) : []));
  return { query, searching, hits };
}
