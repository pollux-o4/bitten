type Coda = 'none' | 'rieul' | 'other';

const RIEUL_JONGSEONG_INDEX = 8;
const DIGIT: Record<string, Coda> = {
  '0': 'other',
  '1': 'rieul',
  '3': 'other',
  '6': 'other',
  '7': 'rieul',
  '8': 'rieul',
};
const LATIN: Record<string, Coda> = { l: 'rieul', r: 'rieul', m: 'other', n: 'other' };

function codaOf(word: string): Coda {
  const last = word.trimEnd().at(-1) ?? '';
  const code = last.charCodeAt(0) - 0xac00;
  if (code >= 0 && code < 11172) {
    const jong = code % 28;
    return jong === 0 ? 'none' : jong === RIEUL_JONGSEONG_INDEX ? 'rieul' : 'other';
  }
  return DIGIT[last] ?? LATIN[last.toLowerCase()] ?? 'none';
}

const PAIRS: ReadonlyArray<readonly [mark: string, withCoda: string, without: string, rieulAsNone?: true]> = [
  ['(으)로', '으로', '로', true],
  ['을(를)', '을', '를'],
  ['이(가)', '이', '가'],
  ['은(는)', '은', '는'],
  ['과(와)', '과', '와'],
  ['(이)라', '이라', '라'],
];

export const JOSA_MARKS = PAIRS.map(([mark]) => mark);

export function attachJosa(value: string, rest: string): string {
  const pair = PAIRS.find(([mark]) => rest.startsWith(mark));
  if (!pair) return rest;
  const [mark, withCoda, without, rieulAsNone] = pair;
  const coda = codaOf(value);
  const has = coda === 'other' || (coda === 'rieul' && !rieulAsNone);
  return (has ? withCoda : without) + rest.slice(mark.length);
}
