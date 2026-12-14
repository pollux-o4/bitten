import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import type { AssistChatDto } from './assist.ts';
import { assistChatWire, publishSharedWire } from './wire.ts';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

describe('ADR-0028 wire', () => {
  it('assist_002_chat_roundtrip_keeps_asset_and_device_images', () => {
    const dto: AssistChatDto = {
      messages: [
        {
          role: 'user',
          content: 'hi',
          images: [
            { kind: 'asset', id: 'a1' },
            { kind: 'data', type: 'image/png', bytes: png },
          ],
        },
        { role: 'assistant', content: 'ok' },
      ],
    };
    expect(v.parse(assistChatWire.dto, assistChatWire.decode(assistChatWire.encode(dto)))).toEqual(dto);
  });

  it('wire_rejects_broken_body', () => {
    expect(() => publishSharedWire.decode(new Uint8Array([0xff, 0xff, 0xff]))).toThrow();
  });
});
