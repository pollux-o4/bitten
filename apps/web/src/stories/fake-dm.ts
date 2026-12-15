// 가짜 host의 SHARE-011 메시지: 실제 host처럼 봉투만 나른다(본문을 모른다). 처음 글은 시험 열쇠로 봉해 둔다.
// 열쇠가 있는 사람: 나(a-민지)·지수·방장. 나머지는 열쇠가 없어 「보낼 수 없음」 상태를 보여 준다.
import { type EnvelopeDto, keyId, type SealKeyDto } from '@bitten/contracts';
import { newNonce, sealFor, withIds } from '../lib/dm-seal.ts';
import { DM_FIXTURE, dmPrivate, dmPublic } from './dm-fixture.ts';

const ME = 'a-민지';
type Person = keyof typeof DM_FIXTURE;
const keysOf = (who: string): SealKeyDto[] => (who in DM_FIXTURE ? [dmPublic(DM_FIXTURE[who as Person])] : []);

interface Stored {
  id: string;
  from: string;
  to: string;
  at: number;
  read: boolean;
  nonce: string;
  envelopes: EnvelopeDto[];
}
const LONG = '노을 지는 바닷가 필름 사진, 역광 실루엣, seed 고정하면 비슷하게 나옴 · '.repeat(14);
const SEED: { from: Person; to: Person; text: string; ago: number; read: boolean }[] = [
  { from: ME, to: 'host', text: '오늘 GPU 써도 돼?', ago: 4e6, read: true },
  { from: 'host', to: ME, text: '응 저녁까지 써', ago: 36e5, read: true },
  { from: 'a-지수', to: ME, text: LONG.slice(0, 990), ago: 12e5, read: true },
  { from: 'a-지수', to: ME, text: '노을 사진 프롬프트 알려줘', ago: 9e5, read: false },
  { from: 'a-지수', to: ME, text: 'https://example.test/아주/긴/주소/'.repeat(4), ago: 8e5, read: false },
];

async function seal(from: Person, to: Person, text: string) {
  const sender = { id: await keyId(dmPublic(DM_FIXTURE[from])), priv: await dmPrivate(DM_FIXTURE[from]) };
  const nonce = newNonce();
  const keys = await withIds([...keysOf(to), ...keysOf(from)]);
  return { nonce, envelopes: await sealFor(sender, keys, { text, partner: to, nonce }) };
}

const rooms = new Map<string, Promise<Stored[]>>();
let seq = 0;
const roomOf = (s: string) => {
  let r = rooms.get(s);
  if (!r) {
    const now = Date.now();
    r =
      s === 'shared-circle'
        ? Promise.all(
            SEED.map(async (m, i) => ({
              id: `d${i}`,
              from: m.from,
              to: m.to,
              at: now - m.ago,
              read: m.read,
              ...(await seal(m.from, m.to, m.text)),
            })),
          )
        : Promise.resolve([]);
    rooms.set(s, r);
  }
  return r;
};
const dto = (m: Stored) => ({ id: m.id, at: m.at, mine: m.from === ME, nonce: m.nonce, envelopes: m.envelopes });

export const DM_PATH = /^\/api\/(?:share|member)\/(messages|dm-keys)(?:\/([^/?]+))?$/;

function threadsOf(room: Stored[]) {
  const by = new Map<string, { with: string; last: Stored; unread: number }>();
  for (const m of room) {
    const w = m.from === ME ? m.to : m.from;
    const row = by.get(w) ?? { with: w, last: m, unread: 0 };
    if (m.at >= row.last.at) row.last = m;
    if (m.to === ME && !m.read) row.unread += 1;
    by.set(w, row);
  }
  return [...by.values()].sort((a, b) => b.last.at - a.last.at).map((r) => ({ ...r, last: dto(r.last) }));
}

/** 경로가 메시지면 [상태, 본문]. body는 POST 본문(JSON). */
export async function dmRespond(
  s: string,
  method: string | undefined,
  path: string,
  body: unknown,
): Promise<[number, unknown]> {
  const [, kind, raw] = DM_PATH.exec(path) ?? [];
  const other = decodeURIComponent(raw ?? '');
  if (kind === 'dm-keys')
    return method === 'POST' ? [204, undefined] : [200, { mine: keysOf(ME), theirs: keysOf(other) }];
  const room = await roomOf(s);
  const between = room.filter((m) => (m.from === ME && m.to === other) || (m.from === other && m.to === ME));
  if (other && method === 'POST') {
    const sent = body as { nonce: string; envelopes: EnvelopeDto[] };
    const m: Stored = { id: `d${++seq}x`, from: ME, to: other, at: Date.now(), read: false, ...sent };
    room.push(m);
    return [200, dto(m)];
  }
  if (other) {
    for (const m of between) if (m.to === ME) m.read = true;
    return [200, between.map(dto)];
  }
  return [200, threadsOf(room)];
}
