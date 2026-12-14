import { JOSA_MARKS } from './josa';

/**
 * UI-005 사전 문구 규칙(사람이 읽는 말). 새 어긋남은 여기 표에 한 줄 더해 검사로 막는다.
 * 개발 용어 → 화면 말: 왼쪽 낱말이 화면 문구에 나오면 오른쪽 말로 바꾼다.
 */
export const PLAIN_WORDS: Readonly<Record<string, string>> = {
  빌드: '개발용 앱',
  버블: '단추',
  '설정 글': '설정 코드',
};

/** 조사 표시가 자리표시자 바로 뒤에 있지 않은 곳. 이름이 없으면 글쓴이가 조사를 직접 고른다. */
const strayJosa = (v: string) =>
  JOSA_MARKS.some((mark) =>
    v
      .split(mark)
      .slice(0, -1)
      .some((before) => !before.endsWith('}')),
  );

const DEV_WORDS = Object.keys(PLAIN_WORDS);

/** 묻지 않은 안심 꼬리말("~하지 않음"). 칸 아래에는 형식·할 일만 두고, 공개 범위는 긍정형("~만 전송")으로 적는다. */
const REASSURING = /보내지 않|밖으로 보내|남지 않음/;

export function copyViolations(dict: Readonly<Record<string, string>>): string[] {
  return Object.entries(dict)
    .filter(([, v]) => strayJosa(v) || REASSURING.test(v) || DEV_WORDS.some((w) => v.includes(w)))
    .map(([k]) => k);
}
