import { JOSA_MARKS } from './josa';

/**
 * UI-005 사전 문구 규칙 표(전략 하나 = 규칙 하나). 새 어긋남은 표에 한 줄을 더해 검사로 막는다.
 * 검사는 `copyViolations` 한 곳에서 사전을 한 번 훑는다.
 */

/** 개발 용어 → 화면 말. 왼쪽 낱말이 화면 문구에 나오면 오른쪽 말로 바꾼다. */
export const PLAIN_WORDS: Readonly<Record<string, string>> = {
  빌드: '개발용 앱',
  버블: '단추',
  '설정 글': '설정 코드',
  'bitten host': 'bitten 서버',
};

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const DEV_WORD = new RegExp(Object.keys(PLAIN_WORDS).map(literal).join('|'));
/** 자리표시자(`}`) 바로 뒤가 아닌 조사 표시: 이름이 없으면 글쓴이가 조사를 직접 고른다. */
const STRAY_JOSA = new RegExp(`(?<!\\})(?:${JOSA_MARKS.map(literal).join('|')})`);
/** 명사형으로 끝낸다(번역체 서술 어미 없이). "필요"·"주요"는 명사·관형사라 뺀다. 묻는 문구(물음표)는 예외. */
const SENTENCE_END = /((?<!필)(?<!주)요|니다|다|죠)[.!]?$|((?<!필)(?<!주)요|니다)[.!]?\s/;
/** 묻지 않은 안심 꼬리말. 칸 아래는 형식·할 일만, 공개 범위는 긍정형("~만 전송")으로. */
const REASSURING = /보내지 않|밖으로 보내|남지 않음/;

export const COPY_RULES: Readonly<Record<string, (value: string) => boolean>> = {
  devWord: (v) => DEV_WORD.test(v),
  strayJosa: (v) => STRAY_JOSA.test(v),
  sentenceEnd: (v) => !v.trimEnd().endsWith('?') && SENTENCE_END.test(v.trimEnd()),
  reassuring: (v) => REASSURING.test(v),
};

/** 어긋난 곳을 `규칙:키`로. 비면 통과. */
export function copyViolations(dict: Readonly<Record<string, string>>): string[] {
  const rules = Object.entries(COPY_RULES);
  return Object.entries(dict).flatMap(([k, v]) => rules.filter(([, bad]) => bad(v)).map(([rule]) => `${rule}:${k}`));
}
