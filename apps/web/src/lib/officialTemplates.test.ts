import type { ModelDownloadState } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { indexDownloads, isActionable, modelKey, progressOf } from './officialTemplates';

const d = (name: string, directory: string, received = 0, total = 0): ModelDownloadState => ({
  engine: 'e',
  name,
  directory,
  received,
  total,
  status: 'running',
});

describe('wf_002_official_templates', () => {
  it('wf_002_actionable_states: 새 템플릿·업데이트만 받을 일이 있다', () => {
    expect(['new', 'update', 'deleted', 'modified', 'current'].filter((s) => isActionable(s as never))).toEqual([
      'new',
      'update',
    ]);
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
});
