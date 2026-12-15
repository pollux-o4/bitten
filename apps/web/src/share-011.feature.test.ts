import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { EnvelopeDto, SealKeyDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { type DmKey, newNonce, openFrom, safetyNumber, sealFor, withIds } from './lib/dm-seal';

// SHARE-011 5·7 기기 쪽 정본(ADR-0029). host는 봉투를 나르기만 하므로 여기서 host의 조작을 흉내 낸다.
const feature = await loadFeature('apps/web/features/SHARE-011.feature');

interface Person {
  priv: CryptoKey;
  me: DmKey;
}
async function person(): Promise<Person> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const { x = '', y = '' } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const key: SealKeyDto = { kty: 'EC', crv: 'P-256', x, y };
  const [me] = await withIds([key]);
  if (!me) throw new Error('no key');
  return { priv: pair.privateKey, me };
}
const as = (p: Person) => ({ id: p.me.id, priv: p.priv });

describeFeature(feature, ({ Background, Scenario, ScenarioOutline }) => {
  let jisu: Person;
  let minji: Person;
  let host: Person;
  const send = async (text: string) => {
    const nonce = newNonce();
    const envelopes = await sealFor(as(jisu), [minji.me, jisu.me], { text, partner: 'a-민지', nonce });
    return { nonce, envelopes };
  };
  const forMinji = { partner: 'a-지수', mine: [] as DmKey[], theirs: [] as DmKey[] };

  Background(({ Given }) => {
    Given('지수와 민지가 각자 메시지 열쇠를 가졌고 방장은 둘 다 모른다', async () => {
      [jisu, minji, host] = await Promise.all([person(), person(), person()]);
      forMinji.mine = [minji.me];
      forMinji.theirs = [jisu.me];
    });
  });

  Scenario('share_011_seal_roundtrip 지수가 봉한 글은 민지와 지수 자신의 기기만 연다', ({ When, Then, And }) => {
    let msg: { nonce: string; envelopes: EnvelopeDto[] };
    When('지수가 민지에게 {string}를 봉해 보내면', async (_, text: string) => {
      msg = await send(text);
    });
    Then('민지 기기는 {string}를 읽는다', async (_, text: string) => {
      expect(await openFrom(as(minji), msg, forMinji)).toBe(text);
    });
    And('지수의 다른 기기도 자기가 보낸 {string}를 읽는다', async (_, text: string) => {
      expect(await openFrom(as(jisu), msg, { partner: 'a-민지', mine: [jisu.me], theirs: [minji.me] })).toBe(text);
    });
    And('방장 열쇠로는 어느 봉투도 열리지 않는다', async () => {
      const stolen = { ...msg, envelopes: msg.envelopes.map((e) => ({ ...e, to: host.me.id })) };
      expect(
        await openFrom(as(host), stolen, { partner: 'a-지수', mine: [host.me], theirs: [jisu.me] }),
      ).toBeUndefined();
    });
  });

  ScenarioOutline(
    'share_011_reject_tamper host가 봉투를 <조작>하면 기기는 열 수 없는 글로 둔다',
    ({ When, Then }, ex) => {
      let msg: { nonce: string; envelopes: EnvelopeDto[] };
      When('지수가 민지에게 "노을 프롬프트"를 봉해 보내고 host가 <조작>', async () => {
        msg = await send('노을 프롬프트');
        const how = String(ex['조작']);
        if (how.startsWith('nonce')) msg = { ...msg, nonce: newNonce() };
        if (how.startsWith('방장')) {
          const forged = await sealFor(as(host), [minji.me], { text: '돈 보내', partner: 'a-민지', nonce: msg.nonce });
          msg = { ...msg, envelopes: forged.map((e) => ({ ...e, from: jisu.me.id })) };
        }
        if (how.startsWith('봉투')) {
          msg = {
            ...msg,
            envelopes: msg.envelopes.map((e) => ({
              ...e,
              box: `${e.box.slice(0, -2)}${e.box.endsWith('AA') ? 'BB' : 'AA'}`,
            })),
          };
        }
      });
      Then('민지 기기는 그 글을 열 수 없다', async () => {
        expect(await openFrom(as(minji), msg, forMinji)).toBeUndefined();
      });
    },
  );

  Scenario('share_011_safety_same 안전 번호는 두 사람 화면에서 같고 열쇠가 바뀌면 달라진다', ({ Then, And }) => {
    Then('지수와 민지가 보는 안전 번호는 60자리로 같다', async () => {
      const a = await safetyNumber([jisu.me.id, minji.me.id]);
      const b = await safetyNumber([minji.me.id, jisu.me.id]);
      expect(a.join('')).toMatch(/^\d{60}$/);
      expect(a).toEqual(b);
    });
    And('민지 열쇠가 바뀌면 안전 번호가 달라진다', async () => {
      const next = await person();
      expect(await safetyNumber([jisu.me.id, next.me.id])).not.toEqual(await safetyNumber([jisu.me.id, minji.me.id]));
    });
  });
});
