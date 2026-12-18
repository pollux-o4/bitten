import { describe, expect, it } from 'vitest';
import { generateHostKeys, initiate, respond } from './e2e.ts';

async function pair() {
  const host = await generateHostKeys();
  const psk = crypto.getRandomValues(new Uint8Array(32));
  const phone = await initiate(host.publicRaw, psk);
  const done = await respond(host, psk, phone.hello);
  const phoneCh = await phone.finish(done?.reply ?? new Uint8Array());
  if (!done || !phoneCh) throw new Error('handshake');
  return { phone: phoneCh, host: done.channel };
}

describe('e2e channel', () => {
  it('relay_001_e2e_rejects_tampered_replayed_and_reordered_messages', async () => {
    const a = await pair();
    const m1 = await a.phone.seal(new TextEncoder().encode('one'));
    const m2 = await a.phone.seal(new TextEncoder().encode('two'));
    expect(new TextDecoder().decode((await a.host.open(m1)) ?? new Uint8Array())).toBe('one');
    expect(await a.host.open(m1)).toBeNull(); // 재전송

    const b = await pair();
    const t = await b.phone.seal(new Uint8Array([1, 2, 3]));
    t[0] = (t[0] ?? 0) ^ 1;
    expect(await b.host.open(t)).toBeNull(); // 변조

    const c = await pair();
    await c.phone.seal(new Uint8Array([1]));
    expect(await c.host.open(await c.phone.seal(new Uint8Array([2])))).toBeNull(); // 순서 뒤바뀜
    expect(m2.byteLength).toBe(3 + 16);
  });

  it('relay_001_e2e_session_keys_differ_each_connection', async () => {
    const host = await generateHostKeys();
    const psk = crypto.getRandomValues(new Uint8Array(32));
    const p1 = await initiate(host.publicRaw, psk);
    const p2 = await initiate(host.publicRaw, psk);
    expect(Buffer.from(p1.hello).equals(Buffer.from(p2.hello))).toBe(false);
  });
});
