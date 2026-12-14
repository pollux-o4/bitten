/**
 * UI-002 설정 찾기(도메인을 모르는 순수 엔진). 방장·참여자 설정이 같은 엔진을 쓴다.
 * 순위: 제목 앞부분 → 제목 속 → 현재 값·관련어. 같은 순위는 목록 차례 그대로(안정 정렬).
 * 한글은 초성만 적어도 찾는다(ㄱㅇㅈㅂ → 개인정보, 국내 앱 관례).
 */
import { computed, ref } from 'vue';

export interface Searchable<Id> {
  id: Id;
  title: string;
  /** 제목 밖에서 찾을 글: 현재 값 한 줄, 관련어 묶음 등. */
  extra: readonly string[];
}

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const SYLLABLE_FIRST = 0xac00;
const SYLLABLE_LAST = 0xd7a3;
const PER_INITIAL = 588; // 중성 21 × 종성 28
const ONLY_INITIALS = new RegExp(`^[${INITIALS}]+$`);

/** 대소문자·전각·띄어쓰기 차이를 지운다. NFKC는 초성(호환 자모)도 바꾸니 양쪽 모두 접은 뒤 견준다. */
const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
/** 음절을 초성으로 바꾼다(그 밖의 글자는 그대로). */
const initials = (s: string) =>
  Array.from(s, (ch) => {
    const c = ch.codePointAt(0) ?? 0;
    return c >= SYLLABLE_FIRST && c <= SYLLABLE_LAST ? INITIALS[Math.floor((c - SYLLABLE_FIRST) / PER_INITIAL)] : ch;
  }).join('');

type Word = { ko: boolean; w: string };
type Folded = { title: string; rest: string; titleKo: string; restKo: string };

/** 쉼표·띄어쓰기로 나눈 말. 초성만인지는 접기 전에 본다. */
const parse = (query: string): Word[] =>
  query
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((w) => ({ ko: ONLY_INITIALS.test(w), w: fold(w) }));

/** 모든 말이 맞아야 한다(AND). 순위는 가장 약하게 맞은 말을 따른다: 0 제목 앞 · 1 제목 속 · 2 그 밖 · -1 안 맞음. */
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

/** 찾을 글은 항목마다 한 번만 접어 둔다(공간 O(글 길이 합)). 물음 하나는 O(n · 글 길이) + 정렬 O(k log k). */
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

/** 화면용: 목록이 바뀔 때만 색인을 다시 만들고, 찾는 말이 바뀔 때마다 걸러 낸다. */
export function useSettingsSearch<Id>(items: () => readonly Searchable<Id>[]) {
  const query = ref('');
  const find = computed(() => createSearch(items()));
  const searching = computed(() => !!query.value.trim());
  const hits = computed(() => (searching.value ? find.value(query.value) : []));
  return { query, searching, hits };
}
