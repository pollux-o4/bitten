// GAL-001 7: 소리 결과 — 종류 판정 · 가져오기 · 파일 응답.
import { createFakeComfy, silentWav } from '@bitten/comfy';
import { soundArt } from '@bitten/contracts';
import type { HistoryItem } from '@bitten/domain';
import { afterAll, describe, expect, it } from 'vitest';
import { createComfyImporter } from './comfy-import.ts';
import { mediaFields } from './media.ts';
import { createMemoryStore } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

afterAll(closeTestHosts);

/** 48kHz · 총 336000 표본(7초) STREAMINFO만 있는 FLAC 머리. */
function flacHead(): Uint8Array {
  const b = new Uint8Array(8 + 34 + 16);
  b.set([0x66, 0x4c, 0x61, 0x43, 0x80, 0, 0, 34]);
  const rate = 48000;
  const total = 336000;
  const at = 18;
  b[at] = (rate >> 12) & 0xff;
  b[at + 1] = (rate >> 4) & 0xff;
  b[at + 2] = ((rate & 0x0f) << 4) | (0 << 1);
  b[at + 3] = 0x0f & Math.floor(total / 2 ** 32);
  b[at + 4] = (total >>> 24) & 0xff;
  b[at + 5] = (total >>> 16) & 0xff;
  b[at + 6] = (total >>> 8) & 0xff;
  b[at + 7] = total & 0xff;
  return b;
}

const wav = () => silentWav(0.5);

describe('GAL-001 7 소리 결과', () => {
  it('gal_001_audio_comfy_import_brings_saveaudio_output', async () => {
    const store = createMemoryStore();
    const history: HistoryItem[] = [
      { promptId: 'tts-1', images: [{ filename: 'VoxCPM2_00001.flac', subfolder: 'audio', type: 'output' }] },
    ];
    const engine = { ...createFakeComfy('fake', { history }), image: async () => flacHead() };
    expect(await createComfyImporter(store, { list: () => [engine] }, () => 1).tick()).toBe(1);
    expect(store.assets.list('library')[0]).toMatchObject({
      media: 'audio',
      mime: 'audio/flac',
      duration: 7,
      sourceId: 'audio/VoxCPM2_00001.flac',
    });
    store.close();
  });

  it('gal_001_audio_empty_done_bitten_job_is_refilled_from_engine_history', async () => {
    const store = createMemoryStore();
    const job = {
      id: 'job-tts',
      promptId: 'tts-1',
      engine: 'fake',
      status: 'done' as const,
      progress: 1,
      createdAt: 5,
      seed: 9,
      assetIds: [],
      prompt: '안녕하세요',
      model: 'voxcpm2-tts',
      aspect: '1:1' as const,
      width: 1024,
      height: 1024,
      steps: 1,
    };
    store.saveJob(job);
    const history: HistoryItem[] = [
      {
        promptId: 'tts-1',
        images: [
          { filename: 'a.flac', subfolder: 'audio', type: 'output' },
          { filename: 'p.flac', subfolder: '', type: 'temp' },
        ],
      },
    ];
    const engine = { ...createFakeComfy('fake', { history }), image: async () => flacHead() };
    expect(await createComfyImporter(store, { list: () => [engine] }, () => 1).tick()).toBe(1);
    const [asset] = store.assets.list('library');
    expect(asset).toMatchObject({ jobId: 'job-tts', origin: 'bitten', prompt: '안녕하세요', media: 'audio' });
    expect(store.getJob('job-tts')?.assetIds).toEqual([asset?.id]);
    store.close();
  });

  it('gal_001_audio_old_cursor_rescans_once', async () => {
    const store = createMemoryStore();
    store.importCursors.save({ id: 'fake', createdAt: 0, cursor: 'tts-1' });
    const history: HistoryItem[] = [
      { promptId: 'tts-1', images: [{ filename: 'a.flac', subfolder: '', type: 'output' }] },
    ];
    const engine = { ...createFakeComfy('fake', { history }), image: async () => flacHead() };
    const importer = createComfyImporter(store, { list: () => [engine] }, () => 1);
    expect(await importer.tick()).toBe(1);
    expect(await importer.tick()).toBe(0);
    store.close();
  });

  it('gal_001_audio_file_served_with_mime_and_thumb_is_sound_art', async () => {
    const store = createMemoryStore();
    const bytes = flacHead();
    await store.assets.put(
      {
        id: 'a1',
        jobId: 'j',
        prompt: '',
        model: 'comfyui',
        seed: 0,
        createdAt: 1,
        favorite: false,
        location: 'library',
        ...mediaFields(bytes),
      },
      bytes,
    );
    const { base } = await startTestHost({}, store);
    const original = await fetch(`${base}/api/assets/a1/file`);
    expect(original.headers.get('content-type')).toBe('audio/flac');
    expect(new Uint8Array(await original.arrayBuffer())).toEqual(bytes);
    const thumb = await fetch(`${base}/api/assets/a1/file?size=thumb`);
    expect(thumb.headers.get('content-type')).toBe('image/svg+xml');
    expect(await thumb.text()).toBe(soundArt('a1', 7));
  });

  it('gal_001_audio_sound_art_is_stable_and_inert', () => {
    const art = soundArt('same', 7.4);
    expect(soundArt('same', 7.4)).toBe(art);
    expect(soundArt('other', 7.4)).not.toBe(art);
    expect(art).toContain('0:07');
    expect(art).not.toMatch(/<script|href=|on\w+=/i);
  });
});
