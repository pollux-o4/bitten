import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { HELP, splitNames, type Tutorial } from './lib/help';
import { parseRoute } from './lib/views';

// HELP-001 사례의 정본은 features/HELP-001.feature.
const feature = await loadFeature('apps/web/features/HELP-001.feature');
const DIR = join(import.meta.dirname, '../../../docs/tutorials');

describeFeature(feature, ({ Scenario }) => {
  Scenario('도움말은 docs/tutorials 파일을 그대로 싣는다', ({ Given, When, Then }) => {
    let files: string[] = [];
    let list: readonly Tutorial[] = [];
    Given('docs/tutorials의 튜토리얼 파일들', () => {
      files = readdirSync(DIR)
        .filter((f) => /^\d{2}-[^.]+\.md$/.test(f))
        .sort();
    });
    When('앱의 도움말 목록을 읽으면', () => {
      list = HELP;
    });
    Then('파일마다 제목·시작 화면·단계가 파일 내용과 같다', () => {
      expect(files.length).toBeGreaterThanOrEqual(3);
      expect(list.map((t) => `${t.id}.md`)).toEqual(files);
      for (const t of list) {
        const md = readFileSync(join(DIR, `${t.id}.md`), 'utf8');
        expect(md).toContain(`# ${t.title}`);
        expect(md).toContain(`화면: #${t.screen}`);
        expect(t.screen, t.id).not.toBe('');
        expect(t.steps.length, t.id).toBeGreaterThan(0);
        for (const s of t.steps) expect(md).toContain(s);
      }
    });
  });

  Scenario('단계 속 「이름」은 화면 이름으로 표시한다', ({ Given, When, Then }) => {
    let step = '';
    let parts: ReturnType<typeof splitNames> = [];
    Given('"「홈」에서 「생성」을 누른다" 단계', () => {
      step = '「홈」에서 「생성」을 누른다';
    });
    When('단계를 나누면', () => {
      parts = splitNames(step);
    });
    Then('"홈"과 "생성"이 이름 조각이고 나머지는 글 조각이다', () => {
      expect(parts).toEqual([
        { name: true, text: '홈' },
        { name: false, text: '에서 ' },
        { name: true, text: '생성' },
        { name: false, text: '을 누른다' },
      ]);
    });
  });

  Scenario('설정에서 도움말을 열 수 있다', ({ Given, When, Then }) => {
    let view = '';
    Given('화면 목록', () => {});
    When('도움말 주소를 읽으면', () => {
      view = parseRoute('#help/01-first-image').view;
    });
    Then('도움말 화면이 열린다', () => expect(view).toBe('help'));
  });
});
