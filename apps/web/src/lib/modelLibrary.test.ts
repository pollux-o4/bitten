import { describe, expect, it } from 'vitest';
import { filterGroups, groupModels, kindLabel, shortPath } from './modelLibrary';

describe('HOST-003 모델 목록 묶기', () => {
  const models = [
    { kind: 'loras', name: 'style/a.safetensors', bytes: 100, engines: ['amd', 'nv'] },
    { kind: 'loras', name: 'b.safetensors', engines: ['amd'] },
    { kind: 'loras', name: 'c.safetensors', bytes: 300, engines: ['amd', 'nv'] },
    { kind: 'checkpoints', name: 'big.safetensors', bytes: 9000, engines: ['nv'] },
    { kind: 'odd_kind', name: 'x.pt', bytes: 1, engines: ['amd', 'nv'] },
  ];
  const labels = { amd: 'AMD', nv: 'NVIDIA' };

  it('host_003_group_by_kind: 종류별로 묶고 합계 큰 종류·큰 파일부터, 크기 모르는 파일은 끝에', () => {
    const groups = groupModels(models, labels);
    expect(groups.map((g) => g.kind)).toEqual(['checkpoints', 'loras', 'odd_kind']);
    const loras = groups[1];
    expect(loras).toMatchObject({ label: 'LoRA', bytes: 400, unknown: 1 });
    expect(loras?.rows.map((r) => r.base)).toEqual(['c.safetensors', 'a.safetensors', 'b.safetensors']);
    expect(loras?.rows[1]).toMatchObject({ dir: 'style', base: 'a.safetensors', only: '' });
  });

  it('host_003_only_some_engines: 일부 엔진만 보는 파일은 그 엔진 라벨을 단다(엔진 하나면 달지 않는다)', () => {
    expect(groupModels(models, labels)[0]?.rows[0]?.only).toBe('NVIDIA');
    expect(groupModels(models, { nv: 'NVIDIA' })[0]?.rows[0]?.only).toBe('');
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

  it('host_003_filter_groups: 이름·폴더·종류로 거르고 합계를 다시 센다', () => {
    const groups = groupModels(
      [
        { kind: 'loras', name: 'flux/detail.safetensors', bytes: 10, engines: ['a'] },
        { kind: 'loras', name: 'anime.safetensors', bytes: 20, engines: ['a'] },
        { kind: 'vae', name: 'flux-vae.safetensors', bytes: 5, engines: ['a'] },
      ],
      { a: 'A' },
    );
    const byName = filterGroups(groups, ' FLUX ');
    expect(byName.map((g) => [g.kind, g.rows.length, g.bytes])).toEqual([
      ['loras', 1, 10],
      ['vae', 1, 5],
    ]);
    expect(filterGroups(groups, 'lora').map((g) => g.rows.length)).toEqual([2]); // 종류 라벨이 맞으면 그 종류 전부
    expect(filterGroups(groups, 'zzz')).toEqual([]);
    expect(filterGroups(groups, '')).toHaveLength(2);
  });
});
