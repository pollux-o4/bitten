// ADR-0034: 친구 기기에서 푼 소리 결과는 방장 쪽과 같은 소리 칸(그림·재생기)으로 보인다.
import type { JobDto } from '@bitten/contracts';
import { expect, it } from 'vitest';
import { ref, shallowReactive } from 'vue';
import { type MemberPhotos, memberGallery } from './member-gallery';

it('share_008_audio_opened_sound_is_audio_photo_with_art_thumb', () => {
  const job = { id: 'j', prompt: '안녕', model: '', width: 512, height: 512, assetIds: ['s', 'p'], createdAt: 1 };
  const list = {
    items: ref([
      { id: 's', createdAt: 1, alt: '' },
      { id: 'p', createdAt: 1, alt: '' },
    ]),
    srcs: ref({ s: 'blob:s', p: 'blob:p' }),
    phase: ref('ready'),
    reload: async () => undefined,
    sounds: shallowReactive(new Map([['s', { mime: 'audio/wav', duration: 2.5 }]])),
  } as unknown as MemberPhotos;
  const g = memberGallery({ jobs: ref([job as JobDto]), room: ref('방'), list });
  const [sound, picture] = g.photos.value;
  expect(sound).toMatchObject({ id: 's', media: 'audio', mime: 'audio/wav', duration: 2.5, width: 0 });
  expect(picture).toMatchObject({ id: 'p', width: 512 });
  expect(picture?.media).toBeUndefined();
  expect(g.thumb('s')).toMatch(/^data:image\/svg\+xml/);
  expect(g.src('s')).toBe('blob:s');
  expect(g.thumb('p')).toBe('blob:p');
});
