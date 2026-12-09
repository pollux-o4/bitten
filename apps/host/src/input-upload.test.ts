import { describe, expect, it, vi } from 'vitest';
import { createInputUploader } from './input-upload.ts';

describe('gal_001_input_upload', () => {
  it('gal_001_dedupes_same_bytes_within_request', async () => {
    const upload = vi.fn(async (_bytes: Uint8Array, name: string) => `uploaded_${name}`);
    const ensureInput = createInputUploader({ upload });
    const bytes = new Uint8Array([1, 2, 3, 4]);

    const first = await ensureInput(bytes, 'a.png');
    const second = await ensureInput(new Uint8Array([1, 2, 3, 4]), 'b.png');

    expect(first).toBe('uploaded_a.png');
    expect(second).toBe('uploaded_a.png');
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('gal_001_uploads_different_bytes_separately', async () => {
    const upload = vi.fn(async (_bytes: Uint8Array, name: string) => `uploaded_${name}`);
    const ensureInput = createInputUploader({ upload });

    const first = await ensureInput(new Uint8Array([1, 2, 3]), 'a.png');
    const second = await ensureInput(new Uint8Array([4, 5, 6]), 'b.png');

    expect(first).toBe('uploaded_a.png');
    expect(second).toBe('uploaded_b.png');
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('gal_001_count_4_uploads_once', async () => {
    const upload = vi.fn(async (_bytes: Uint8Array, name: string) => `uploaded_${name}`);
    const ensureInput = createInputUploader({ upload });
    const bytes = new Uint8Array([7, 8, 9, 10]);

    const results = await Promise.all([
      ensureInput(bytes, 'input.png'),
      ensureInput(bytes, 'input.png'),
      ensureInput(bytes, 'input.png'),
      ensureInput(bytes, 'input.png'),
    ]);

    expect(results).toEqual(['uploaded_input.png', 'uploaded_input.png', 'uploaded_input.png', 'uploaded_input.png']);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('gal_001_retries_after_failed_upload', async () => {
    let calls = 0;
    const upload = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error('network');
      return 'ok.png';
    });
    const ensureInput = createInputUploader({ upload });
    const bytes = new Uint8Array([9]);
    await expect(ensureInput(bytes, 'x.png')).rejects.toThrow('network');
    await expect(ensureInput(bytes, 'x.png')).resolves.toBe('ok.png');
    expect(upload).toHaveBeenCalledTimes(2);
  });
});
