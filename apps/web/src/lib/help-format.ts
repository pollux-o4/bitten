// HELP-001 · import.meta.glob 없이 Node(Playwright)에서도 읽히게 분리.

export interface Tutorial {
  readonly id: string;
  readonly title: string;
  readonly screen: string;
  readonly steps: readonly string[];
}
export interface StepPart {
  readonly name: boolean;
  readonly text: string;
}

const SCREEN_LINE = /^(?:화면|Screen):\s*#(\S+)/;

// UI-011
export function tutorialFile(file: string): { id: string; lang: string } {
  const m = /^(.+?)(?:\.([a-z]{2}))?\.md$/.exec(file);
  return { id: m?.[1] ?? file, lang: m?.[2] ?? 'ko' };
}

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

export function splitNames(step: string): StepPart[] {
  return step
    .split(/(「[^」]+」)/)
    .filter(Boolean)
    .map((text) => (text.startsWith('「') ? { name: true, text: text.slice(1, -1) } : { name: false, text }));
}
