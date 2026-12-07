import { describe, expect, it } from 'vitest';
import { kindLabel, nameParts, shortPath, toRow } from './modelLibrary';

describe('HOST-003 모델 화면 표시 규칙', () => {
  it('host_003_name_parts: 흔한 확장자는 빼고, _ - . 뒤에서만 끊을 조각으로 나눈다', () => {
    expect(nameParts('qwen3.5_9b_int8.safetensors')).toEqual(['qwen3.', '5_', '9b_', 'int8']);
    expect(nameParts('model.gguf')).toEqual(['model.', 'gguf']);
    expect(nameParts('ae')).toEqual(['ae']);
  });

  const labels = { amd: 'AMD', nv: 'NVIDIA' };

  it('host_003_row: 하위 폴더와 파일 이름을 나누고, 크기를 모르면 비운다', () => {
    expect(
      toRow({ kind: 'loras', name: 'style/a.safetensors', bytes: 100, engines: ['amd', 'nv'] }, labels),
    ).toMatchObject({ dir: 'style', base: 'a.safetensors', bytes: 100, only: '' });
    expect(toRow({ kind: 'loras', name: 'b.pt', engines: ['amd', 'nv'] }, labels)).not.toHaveProperty('bytes');
  });

  it('host_003_only_some_engines: 일부 엔진만 보는 파일은 그 엔진 라벨을 단다(엔진 하나면 달지 않는다)', () => {
    const f = { kind: 'vae', name: 'x.pt', bytes: 1, engines: ['nv'] };
    expect(toRow(f, labels).only).toBe('NVIDIA');
    expect(toRow(f, { nv: 'NVIDIA' }).only).toBe('');
  });

  it('host_003_unknown_kind_label: 모르는 종류는 폴더 이름 그대로', () => {
    expect(kindLabel('odd_kind')).toBe('odd_kind');
    expect(kindLabel('vae')).toBe('VAE');
  });

  it('host_003_short_path', () => {
    expect(shortPath('/run/media/u/Fanxiang/ai-model-nvme')).toBe('Fanxiang/ai-model-nvme');
    expect(shortPath('C:\\ai\\models\\comfy')).toBe('models/comfy');
    expect(shortPath('/srv')).toBe('/srv');
  });
});
