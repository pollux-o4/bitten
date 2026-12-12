import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { detectLocale, en, type Locale, saveLocale } from '@bitten/ui';
import { describe, expect, it } from 'vitest';
import { parseTutorial, tutorialFile } from './lib/help-format';

// UI-011 사례의 정본은 features/UI-011.feature.
const feature = await loadFeature('apps/web/features/UI-011.feature');

/** localStorage 대역(기기 저장소). */
const memoryStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('저장한 언어가 없으면 브라우저 언어로 시작한다', ({ Given, When, Then }, vars) => {
    let lang: Locale = 'ko';
    Given('저장한 언어가 없고 브라우저 언어가 "<브라우저>"', () => {});
    When('화면 언어를 정하면', () => {
      lang = detectLocale(null, vars['브라우저']);
    });
    Then('화면 언어는 "<언어>"다', () => {
      expect(lang).toBe(vars['언어']);
    });
  });

  Scenario('설정에서 고른 언어는 다시 열어도 유지된다', ({ Given, When, Then }) => {
    const storage = memoryStorage();
    let lang: Locale = 'ko';
    Given('브라우저 언어가 "ko-KR"인 기기', () => {
      expect(detectLocale(storage.getItem('bitten-locale'), 'ko-KR')).toBe('ko');
    });
    When('설정에서 "en"을 고르고 화면을 다시 열면', () => {
      saveLocale('en', storage);
      lang = detectLocale(storage.getItem('bitten-locale'), 'ko-KR'); // 다시 열기 = 처음부터 다시 정하기
      saveLocale('ko'); // 이 테스트 프로세스의 현재 언어를 원래대로
    });
    Then('화면 언어는 "en"이고 문구도 영어다', () => {
      expect(lang).toBe('en');
      expect(en['nav.home.label']).toBe('Home');
    });
  });
});

const DIR = join(import.meta.dirname, '../../../docs/tutorials');
/** 언어 이름은 그 언어로 쓴다(영어 화면에서도 「한국어」로 보여야 고를 수 있다). */
const NATIVE_NAMES = new Set(['settings.locale.ko']);

describe('UI-011 영어판', () => {
  it('ui_011_en_has_no_hangul: 영어 사전에 한글이 남지 않는다', () => {
    const left = Object.entries(en).filter(([k, v]) => !NATIVE_NAMES.has(k) && /[가-힣]/.test(v));
    expect(left.map(([k]) => k)).toEqual([]);
  });

  it('ui_011_tutorial_en_matches_source: 튜토리얼 영어판은 원본과 단계 수·시작 화면이 같다', () => {
    const files = readdirSync(DIR).filter((f) => /^\d{2}-.+\.md$/.test(f));
    const read = (f: string) => parseTutorial(tutorialFile(f).id, readFileSync(join(DIR, f), 'utf8'));
    const english = files.filter((f) => tutorialFile(f).lang === 'en');
    expect(english.length).toBeGreaterThan(0);
    for (const f of english) {
      const source = `${tutorialFile(f).id}.md`;
      expect(files, f).toContain(source);
      const [a, b] = [read(source), read(f)];
      expect({ steps: b.steps.length, screen: b.screen }, f).toEqual({ steps: a.steps.length, screen: a.screen });
      expect(/[가-힣]/.test(b.title + b.steps.join('')), f).toBe(false);
    }
  });
});
