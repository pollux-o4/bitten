import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { WorkflowLayoutDto } from '@bitten/contracts';
import type { Locale } from '@bitten/ui';
import { expect } from 'vitest';
import { DictionaryNoteTranslator, hashNoteText, LocaleNoteTranslator } from './lib/noteTranslations';
import { type WorkflowNote, workflowNotes } from './lib/workflowNotes';

const feature = await loadFeature('apps/web/features/WF-002-note-i18n.feature');

const makeLayout = (title: string, body: string): WorkflowLayoutDto => ({
  nodes: [
    {
      id: '1',
      type: 'MarkdownNote',
      title,
      x: 0,
      y: 0,
      w: 200,
      h: 100,
      mode: 0,
      widgets: [{ name: 'text', value: body }],
    },
  ],
  groups: [],
  links: [],
});

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline(
    'wf_002_note_i18n_locale 언어 설정과 사전 등록 여부에 따라 번역 또는 원문을 반환한다',
    ({ Given, When, Then }, ex) => {
      let lang: Locale = 'ko';
      let registered = false;
      let notes: WorkflowNote[] = [];

      Given('앱 언어가 {string}이고 사전에 {string}된 노트이다', () => {
        lang = ex['언어'] as Locale;
        registered = ex['등록'] === '있음';
      });
      When('워크플로 노트를 변환하면', () => {
        const dict = registered ? { [hashNoteText('Setup Guide')]: '모델 설치 안내' } : {};
        const translator = new LocaleNoteTranslator({ ko: new DictionaryNoteTranslator(dict) });
        notes = workflowNotes(makeLayout('MarkdownNote', 'Setup Guide'), translator, lang);
      });
      Then('본문은 {string}이고 원문 보존은 {string}이다', () => {
        const first = notes[0];
        const block = first?.blocks[0];
        const text = block && block.kind !== 'table' ? block.parts.map((p) => p.text).join('') : '';
        expect(text).toBe(ex['본문']);
        expect(first?.originalText !== undefined ? '있음' : '없음').toBe(ex['원문보존']);
      });
    },
  );

  Scenario('wf_002_note_i18n_title 커스텀 노트 제목도 함께 번역하고 원문 제목을 보존한다', ({ Given, When, Then }) => {
    let notes: WorkflowNote[] = [];
    const translator = new LocaleNoteTranslator({
      ko: new DictionaryNoteTranslator({
        [hashNoteText('Model Setup')]: '모델 설정',
        [hashNoteText('Setup Guide')]: '모델 설치 안내',
      }),
    });

    Given('앱 언어가 {string}이고 제목과 본문이 모두 사전에 등록된 노트이다', () => {});
    When('워크플로 노트를 변환하면', () => {
      notes = workflowNotes(makeLayout('Model Setup', 'Setup Guide'), translator, 'ko');
    });
    Then('번역된 제목과 원문 제목이 모두 유지된다', () => {
      expect(notes[0]?.title).toBe('모델 설정');
      expect(notes[0]?.originalTitle).toBe('Model Setup');
      expect(notes[0]?.originalText).toBe('Setup Guide');
    });
  });
});
