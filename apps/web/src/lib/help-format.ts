// HELP-001 · 튜토리얼 파일 형식 해석의 유일한 정본. 앱(help.ts)과 e2e 화면 대조(tutorials.spec.ts)가 함께 쓴다.
// 번들러 기능(import.meta.glob)에 의존하지 않아 Node(Playwright)에서도 읽힌다.

export interface Tutorial {
  /** 파일 이름(확장자 없음) = 주소 항목. 예: 01-first-image */
  readonly id: string;
  readonly title: string;
  /** 시작 화면(#없이). */
  readonly screen: string;
  readonly steps: readonly string[];
}
export interface StepPart {
  readonly name: boolean;
  readonly text: string;
}

/** 파일 형식 표식(문구가 아니라 문서 문법). */
const SCREEN_LINE = /^(?:화면|Screen):\s*#(\S+)/;

/** UI-011: 파일 이름 → 튜토리얼 id와 언어. `01-first-image.md`는 원본(ko), `01-first-image.en.md`는 영어판. */
export function tutorialFile(file: string): { id: string; lang: string } {
  const m = /^(.+?)(?:\.([a-z]{2}))?\.md$/.exec(file);
  return { id: m?.[1] ?? file, lang: m?.[2] ?? 'ko' };
}

/** `# 제목` · `화면: #view` · `1. 단계` 줄만 읽는다. 한 번 훑기 O(n). */
export function parseTutorial(id: string, md: string): Tutorial {
  let title = '';
  let screen = '';
  const steps: string[] = [];
  for (const line of md.split('\n')) {
    const step = /^\d+\.\s+(.+)$/.exec(line);
    if (step?.[1]) steps.push(step[1].trim());
    else if (!title && line.startsWith('# ')) title = line.slice(2).trim();
    else screen ||= SCREEN_LINE.exec(line)?.[1] ?? '';
  }
  return { id, title, screen, steps };
}

/** 「이름」을 이름 조각으로 나눈다(화면에 실제로 보이는 글자). */
export function splitNames(step: string): StepPart[] {
  return step
    .split(/(「[^」]+」)/)
    .filter(Boolean)
    .map((text) => (text.startsWith('「') ? { name: true, text: text.slice(1, -1) } : { name: false, text }));
}
