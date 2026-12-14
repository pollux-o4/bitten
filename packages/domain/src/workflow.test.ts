import { describe, expect, it } from 'vitest';
import { applyValues, checkGraph, optionsOf } from './workflow.ts';

const g = {
  '10': { class_type: 'SaveImage', inputs: { images: ['3', 0], filename_prefix: 'x' } },
  '2': { class_type: 'LoadImage', inputs: { image: 'a.png' } },
  '3': { class_type: 'KSampler', inputs: { model: ['1', 0], steps: 8, cfg: 1, add_noise: true, extra: { a: 1 } } },
};

describe('WF-002 옵션', () => {
  it('wf_002_링크가 아닌 값만 옵션이 되고 LoadImage.image는 image다', () => {
    expect(optionsOf(g).map((o) => `${o.key}:${o.kind}`)).toEqual([
      '2.image:image',
      '3.steps:number',
      '3.cfg:number',
      '3.add_noise:boolean',
      '3.extra#/a:number',
      '10.filename_prefix:text',
    ]);
  });
  it('wf_002_부정 프롬프트로만 이어지는 글을 가려낸다', () => {
    const clip = (n: string) => ({ class_type: 'CLIPTextEncode', inputs: { text: n, clip: ['1', 0] } });
    const sampler = { class_type: 'KSampler', inputs: { positive: ['6', 0], negative: ['7', 0] } };
    const graph = {
      '1': { class_type: 'CLIPLoader', inputs: { clip_name: 'c' } },
      '3': sampler,
      '5': { class_type: 'String', inputs: { value: 'bad' } },
      '6': clip('good'),
      '7': { class_type: 'CLIPTextEncode', inputs: { text: ['5', 0], clip: ['1', 0] } },
    };
    expect(
      optionsOf(graph)
        .filter((o) => o.role === 'negative')
        .map((o) => o.key),
    ).toEqual(['5.value']);
    // 같은 글을 양쪽에 쓰면 주 프롬프트다.
    const both = { '3': { ...sampler, inputs: { positive: ['6', 0], negative: ['6', 0] } }, '6': clip('x') };
    expect(optionsOf(both).some((o) => o.role === 'negative')).toBe(false);
  });
  it('wf_002_값 적용은 원본을 바꾸지 않고 없는 키·링크는 거절한다', () => {
    const next = applyValues(g, { '3.steps': 20 });
    expect(next['3']?.inputs.steps).toBe(20);
    expect(g['3'].inputs.steps).toBe(8);
    expect(() => applyValues(g, { '3.model': 1 })).toThrow('unknown option: 3.model');
    expect(() => applyValues(g, { '9.x': 1 })).toThrow('unknown option');
  });
  it('wf_002_API 형식이 아니면 이유를 알려준다', () => {
    expect(checkGraph({ nodes: [], links: [] })).toHaveProperty('error');
    expect(checkGraph({})).toEqual({ error: '노드가 없다' });
    expect(checkGraph(g)).toHaveProperty('graph');
  });
  it('wf_002_upload_inputs_uploads에 있는 키는 image, 없으면 text, uploads 없으면 LoadImage만 image', () => {
    const graph = {
      '1': { class_type: 'LoadImageMask', inputs: { image: 'mask.png', channel: 'alpha' } },
      '2': { class_type: 'VHS_LoadVideo', inputs: { video: 'clip.mp4' } },
      '3': { class_type: 'LoadImage', inputs: { image: 'photo.png' } },
    };
    const withUploads = optionsOf(graph, { uploads: ['1.image', '2.video'] });
    expect(withUploads.find((o) => o.key === '1.image')?.kind).toBe('image');
    expect(withUploads.find((o) => o.key === '2.video')?.kind).toBe('image');
    expect(withUploads.find((o) => o.key === '1.channel')?.kind).toBe('text');
    expect(withUploads.find((o) => o.key === '3.image')?.kind).toBe('text');

    const withoutUploads = optionsOf(graph);
    expect(withoutUploads.find((o) => o.key === '1.image')?.kind).toBe('text');
    expect(withoutUploads.find((o) => o.key === '2.video')?.kind).toBe('text');
    expect(withoutUploads.find((o) => o.key === '3.image')?.kind).toBe('image');
  });
});
