import { ATTACH_BYTES, POST_ATTACH_MAX } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { ApiError } from './http';
import { admitFiles, attachItems, draftToDto, feedErrorCopy, feedPosts } from './post-draft';

describe('share_013_post_draft', () => {
  it('share_013_admitFiles_enforces_size_and_count_limits', () => {
    const small = { name: 'a.png', size: 100, type: 'image/png' };
    const huge = { name: 'big.png', size: ATTACH_BYTES.image + 1, type: 'image/png' };

    expect(admitFiles([small], 0)).toEqual({ accepted: [small] });

    const withBig = admitFiles([huge, small], 0);
    expect(withBig.accepted).toEqual([small]);
    expect(withBig.notice).toBeTruthy();

    const many = Array.from({ length: POST_ATTACH_MAX + 2 }, (_, i) => ({
      name: `f${i}.png`,
      size: 10,
      type: 'image/png',
    }));
    const over = admitFiles(many, 0);
    expect(over.accepted).toHaveLength(POST_ATTACH_MAX);
    expect(over.notice).toBeTruthy();
  });

  it('share_013_draftToDto_builds_attachments_with_optional_poster_settings_and_flags', async () => {
    const img = new File([new Uint8Array([1, 2])], 'a.png', { type: 'image/png' });
    const vid = new File([new Uint8Array([3, 4])], 'b.mp4', { type: 'video/mp4' });
    const posterBytes = new Uint8Array([9, 8]);

    const dto = await draftToDto(
      {
        body: '  hello  ',
        files: [img, vid],
        settings: [{ steps: 20 }, undefined],
        channel: 'art',
        sensitive: true,
        agreed: true,
      },
      async () => posterBytes,
    );

    expect(dto.body).toBe('hello');
    expect(dto.sensitive).toBe(true);
    expect(dto.channel).toBe('art');
    expect(dto.attachments).toHaveLength(2);
    expect(dto.attachments[0]).toMatchObject({ name: 'a.png', settings: { steps: 20 } });
    expect(dto.attachments[1]).toMatchObject({ name: 'b.mp4', poster: posterBytes });

    // Minimal draft without optional fields
    const min = await draftToDto({ body: 'hi', files: [], sensitive: false, agreed: true });
    expect(min).toEqual({ body: 'hi', attachments: [], agreed: true });
  });

  it('share_013_attachItems_feedPosts_and_feedErrorCopy', () => {
    const items = attachItems(
      {
        id: 'p1',
        attachments: [
          { index: 0, kind: 'image', type: 'image/png', size: 10, poster: false },
          { index: 1, kind: 'video', type: 'video/mp4', size: 20, poster: true, name: 'clip.mp4' },
        ],
      },
      (id, idx, poster) => `/a/${id}/${idx}${poster ? '?p=1' : ''}`,
    );
    expect(items[0]).toEqual({ key: 'p1:0', kind: 'image', src: '/a/p1/0', size: 10 });
    expect(items[1]).toEqual({
      key: 'p1:1',
      kind: 'video',
      src: '/a/p1/1',
      poster: '/a/p1/1?p=1',
      name: 'clip.mp4',
      size: 20,
    });

    const sorted = feedPosts([
      { id: 'old', createdAt: 1, pinned: false },
      { id: 'pin1', createdAt: 2, pinned: true },
      { id: 'new', createdAt: 5, pinned: false },
      { id: 'pin2', createdAt: 1, pinned: true },
    ]);
    expect(sorted.map((x) => x.id)).toEqual(['pin1', 'pin2', 'new', 'old']);

    expect(feedErrorCopy(new ApiError('m', 400, 'channel.limit'))).toBeTruthy();
    expect(feedErrorCopy(new ApiError('m', 409, 'channel.duplicate'))).toBeTruthy();
    expect(feedErrorCopy(new ApiError('m', 403, 'channel.forbidden'))).toBeTruthy();
    expect(feedErrorCopy(new ApiError('m', 404, 'channel.notFound'))).toBeTruthy();
    expect(feedErrorCopy(new Error('other'))).toBeTruthy();
  });
});
