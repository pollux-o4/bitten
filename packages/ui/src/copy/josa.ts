/**
 * 이름 뒤 한국어 조사 고르기. 사전에는 `{name}(으)로`처럼 두 꼴을 함께 적고, 화면에는 받침에 맞는 하나만 낸다.
 * 받침은 읽는 소리로 본다: 한글은 글자, 숫자·영문 끝 글자는 읽는 이름(일·엘 등).
 */
type Coda = 'none' | 'rieul' | 'other';

const RIEUL = 8; // 한글 종성 표 안의 ㄹ
const DIGIT: Record<string, Coda> = {
  '0': 'other',
  '1': 'rieul',
  '3': 'other',
  '6': 'other',
  '7': 'rieul',
  '8': 'rieul',
};
const LATIN: Record<string, Coda> = { l: 'rieul', r: 'rieul', m: 'other', n: 'other' };

export function codaOf(word: string): Coda {
  const last = word.trimEnd().at(-1) ?? '';
  const code = last.charCodeAt(0) - 0xac00;
  if (code >= 0 && code < 11172) {
    const jong = code % 28;
    return jong === 0 ? 'none' : jong === RIEUL ? 'rieul' : 'other';
  }
  return DIGIT[last] ?? LATIN[last.toLowerCase()] ?? 'none';
}

/** 두 꼴 표시. 앞 꼴 = 받침 있을 때. (으)로는 ㄹ 받침을 받침 없음처럼 다룬다. */
const PAIRS: ReadonlyArray<readonly [mark: string, withCoda: string, without: string, rieulAsNone?: true]> = [
  ['(으)로', '으로', '로', true],
  ['을(를)', '을', '를'],
  ['이(가)', '이', '가'],
  ['은(는)', '은', '는'],
  ['과(와)', '과', '와'],
  ['(이)라', '이라', '라'],
];

export const JOSA_MARKS = PAIRS.map(([mark]) => mark);

/** 값 바로 뒤 `rest`가 조사 표시로 시작하면 맞는 꼴로 바꾼 나머지를 돌려준다. */
export function attachJosa(value: string, rest: string): string {
  const pair = PAIRS.find(([mark]) => rest.startsWith(mark));
  if (!pair) return rest;
  const [mark, withCoda, without, rieulAsNone] = pair;
  const coda = codaOf(value);
  const has = coda === 'other' || (coda === 'rieul' && !rieulAsNone);
  return (has ? withCoda : without) + rest.slice(mark.length);
}
