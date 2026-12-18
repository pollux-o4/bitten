// ASSIST-002 · ADR-0028: 기기 사진 바이트(protobuf) → host → 도우미 서버. 사진 수·형식 규칙은 계약 테스트(assist_002_images)가 맡는다.
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API } from '@bitten/contracts';
import { assistChatWire } from '@bitten/contracts/wire';
import sharp from 'sharp';
import { afterAll, expect } from 'vitest';
import { openAiCompatible } from './assist-llm.ts';
import { createMemoryStore } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const feature = await loadFeature('apps/host/features/ASSIST-002.feature');
afterAll(closeTestHosts);

describeFeature(feature, ({ Scenario }) => {
  Scenario('기기 사진 바이트가 그대로 도우미 서버까지 간다', ({ Given, When, Then }) => {
    let host: Awaited<ReturnType<typeof startTestHost>>;
    let llm: { messages: { content: { type: string; image_url?: { url: string } }[] }[] } | undefined;

    Given('켜진 도우미', async () => {
      const store = createMemoryStore();
      store.assist.save({ id: 'default', createdAt: 0, enabled: true, url: 'http://llm' });
      host = await startTestHost(
        {
          assistLlm: (conn) =>
            openAiCompatible(conn, async (_i, init) => {
              llm = JSON.parse(String(init?.body));
              return Response.json({ choices: [{ message: { content: '네' } }] });
            }),
        },
        store,
      );
    });
    When('기기 사진 한 장을 protobuf 본문으로 보내면', async () => {
      const bytes = await sharp({ create: { width: 12, height: 16, channels: 3, background: '#123' } })
        .png()
        .toBuffer();
      const res = await host.wire(API.assistChat, assistChatWire, {
        messages: [{ role: 'user', content: '봐줘', images: [{ kind: 'data', type: 'image/png', bytes }] }],
      });
      expect(res.status).toBe(200);
      await res.text();
    });
    Then('도우미 서버는 같은 그림을 받는다', async () => {
      const url = llm?.messages.at(-1)?.content.find((p) => p.type === 'image_url')?.image_url?.url ?? '';
      const meta = await sharp(Buffer.from(url.split(',')[1] ?? '', 'base64')).metadata();
      expect([meta.width, meta.height]).toEqual([12, 16]);
    });
  });
});
