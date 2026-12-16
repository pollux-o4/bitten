import { describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';

vi.mock('./api', () => ({
  api: {
    officialList: async () => [],
    modelDownloads: async () => [
      { engine: 'e', name: 'te.safetensors', directory: 'text_encoders', received: 5, total: 10, status: 'running' },
    ],
  },
}));

describe('WF-002 받기 이어 보기', () => {
  it('wf_002_download_resume_after_reload: 화면을 새로 열면 host가 받는 중인 것을 진행 중으로 보인다', async () => {
    const { useOfficialTemplates } = await import('./officialTemplates');
    const scope = effectScope();
    const t = scope.run(() => useOfficialTemplates(ref('e'), async () => undefined));
    await vi.waitFor(() =>
      expect(t?.downloadOf({ name: 'te.safetensors', directory: 'text_encoders' } as never)?.status).toBe('running'),
    );
    scope.stop();
  });
});
