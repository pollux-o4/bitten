import type { ModelDownloadState, OfficialWorkflowDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import {
  indexDownloads,
  linkUsage,
  localized,
  missingOf,
  modelKey,
  officialWorkflowId,
  progressOf,
  sheetPlan,
  statusOf,
  summarize,
} from './officialTemplates';
import { createTemplateFinder, noFilter } from './templateFilter';

const d = (name: string, directory: string, received = 0, total = 0): ModelDownloadState => ({
  engine: 'e',
  name,
  directory,
  received,
  total,
  status: 'running',
});
const tpl = (title: string, state: OfficialWorkflowDto['state'], present: boolean[] = []): OfficialWorkflowDto => ({
  path: `${title.toLowerCase().replace(/\s+/g, '_')}.json`,
  title,
  state,
  models: present.map((p, i) => ({ name: `m${i}`, size: 2 ** 30, present: p })),
});
const findTemplates = (items: OfficialWorkflowDto[], q: { query?: string; ready?: boolean; kind?: string }) =>
  createTemplateFinder(items).ask({
    ...noFilter(),
    query: q.query ?? '',
    picks: { ...noFilter().picks, ready: q.ready ? ['ready'] : [], kind: q.kind ? [q.kind] : [] },
  }).hits;
const ITEMS = [
  tpl('Flux Dev Text to Image', 'new', [false, true]),
  tpl('SDXL Turbo', 'current', [true]),
  tpl('Wan Image to Video', 'update', []),
  tpl('Qwen Image Edit', 'new', [true]),
];

describe('wf_002_official_catalog', () => {
  it('wf_002_summary_alerts_only_updates: 알릴 것은 받은 것의 업데이트뿐, 새 템플릿은 세지 않는다', () => {
    const s = summarize(ITEMS);
    expect(s.total).toBe(4);
    expect(s.ready).toBe(3);
    expect(s.updates.map((i) => i.title)).toEqual(['Wan Image to Video']);
  });
  it('wf_002_find_ready_scope: 기본 범위는 바로 실행되는 것, 업데이트·받은 것이 앞', () => {
    expect(findTemplates(ITEMS, { ready: true }).map((i) => i.title)).toEqual([
      'Wan Image to Video',
      'SDXL Turbo',
      'Qwen Image Edit',
    ]);
  });
  it('wf_002_find_words_and: 낱말은 순서 무관 AND, 대소문자 무시, 경로도 찾는다', () => {
    expect(findTemplates(ITEMS, { query: 'image flux' }).map((i) => i.title)).toEqual(['Flux Dev Text to Image']);
    expect(findTemplates(ITEMS, { query: 'FLUX', ready: true })).toEqual([]);
    expect(findTemplates(ITEMS, { query: 'turbo.json' })).toHaveLength(1);
  });
  it('wf_002_find_group_then_popular: 분류로 거르고, 같은 무리 안에서는 많이 쓰인 것이 앞', () => {
    const g = [
      { ...tpl('A', 'new'), kind: 'image', usage: 1 },
      { ...tpl('B', 'new'), group: 'Video', kind: 'video', usage: 9 },
      { ...tpl('C', 'new'), kind: 'image', usage: 5 },
    ];
    expect(findTemplates(g, { kind: 'image' }).map((i) => i.title)).toEqual(['C', 'A']);
    expect(findTemplates(g, { query: 'video' }).map((i) => i.title)).toEqual(['B']);
  });
  it('wf_002_localized_falls_back: 한국어가 기본, 번역이 없는 칸은 원문, ENG는 원문 그대로', () => {
    const i = {
      ...tpl('Flux', 'new'),
      group: 'Image',
      description: 'Make images.',
      ko: { title: '플럭스', group: '이미지' },
    };
    expect(localized(i)).toEqual({ title: '플럭스', description: 'Make images.', group: '이미지' });
    expect(localized(i, 'en')).toEqual({ title: 'Flux', description: 'Make images.', group: 'Image' });
    expect(findTemplates([i], { query: '플럭스' })).toHaveLength(1);
  });
  it('wf_002_missing_models: 빠진 모델과 아는 크기만 더한 합', () => {
    const m = missingOf(ITEMS[0] as OfficialWorkflowDto);
    expect(m.models.map((x) => x.name)).toEqual(['m0']);
    expect(m.bytes).toBe(2 ** 30);
    expect(missingOf({ ...tpl('x', 'new'), models: [{ name: 'u' }] }).bytes).toBeUndefined();
  });
  it('wf_002_received_id: 받은 템플릿은 내 워크플로와 같은 id로 연다', () => {
    expect(officialWorkflowId('local', 'image/a.json')).toBe('local:comfyui_official/image/a.json');
  });
  it('wf_002_download_index: 같은 이름도 폴더가 다르면 따로 찾는다', () => {
    const map = indexDownloads([d('a.safetensors', 'loras', 1, 4), d('a.safetensors', 'checkpoints', 3, 4)]);
    expect(map.get(modelKey({ name: 'a.safetensors', directory: 'checkpoints' }))?.received).toBe(3);
    expect(map.get(modelKey({ name: 'a.safetensors' }))).toBeUndefined();
  });
  it('wf_002_progress_unknown_total: 크기를 모르면 0', () => {
    expect(progressOf(d('x', 'y', 5, 0))).toBe(0);
    expect(progressOf(d('x', 'y', 1, 4))).toBe(0.25);
  });
  it('wf_002_model_status: 연결이 있으면 내 파일 기준, 없으면 원본 기준', () => {
    expect(statusOf({ name: 'a', present: true })).toBe('ready');
    expect(statusOf({ name: 'a' })).toBe('missing');
    expect(statusOf({ name: 'a', present: true, linked: 'mine' })).toBe('linked');
    expect(statusOf({ name: 'a', present: false, linked: 'gone' })).toBe('broken');
  });
  it('wf_002_sheet_plan: 받을 수 있는 빠진 모델이 있으면 모델 받기가 주 버튼, 템플릿은 보조 이름', () => {
    const need = { name: 'm', url: 'https://x/m', directory: 'vae' };
    const plan = (state: OfficialWorkflowDto['state'], models: OfficialWorkflowDto['models']) =>
      sheetPlan({ ...tpl('x', state), models });
    expect(plan('current', [need])).toEqual({ models: [need], template: 'openAnyway' });
    expect(plan('new', [need]).template).toBe('getOnly');
    expect(plan('update', [need]).template).toBe('update');
    expect(plan('current', [{ ...need, present: true }])).toEqual({ models: [], template: 'open' });
    // 받을 주소가 없는 모델은 직접 준비해야 하니 주 버튼이 되지 않는다
    expect(plan('new', [{ name: 'm' }])).toEqual({ models: [], template: 'get' });
  });
  it('wf_002_link_usage: 이름별 쓰는 템플릿 수와 폴더별 최근 연결(끊긴 연결은 빼고)', () => {
    const u = linkUsage([
      { ...tpl('a', 'new'), models: [{ name: 'ae', directory: 'vae', present: true, linked: 'mine' }] },
      {
        ...tpl('b', 'new'),
        models: [
          { name: 'ae', directory: 'vae' },
          { name: 'clip', directory: 'text_encoders', present: false, linked: 'gone' },
        ],
      },
    ]);
    expect(u.uses.get('ae')).toBe(2);
    expect(u.recent.get('vae')).toEqual(['mine']);
    expect(u.recent.get('text_encoders')).toBeUndefined();
  });
});
