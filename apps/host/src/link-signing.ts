// SHARE-018 9~11: 방 사이 호출의 서명 붙이기·검증(형식 하나, 양쪽이 공유).
import { randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { canonicalLinkRequest, LINK_NONCE_TTL_MS, linkRequestTimingVerdict } from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { LinkRecord } from './link-records.ts';
import type { LinkTransportReq } from './link-transport.ts';
import { type RoomKey, sha256Base64url, verifyWithRoomKey } from './room-key.ts';
import type { Store } from './store.ts';

export const headerOf = (req: IncomingMessage, name: string): string => {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v) ?? '';
};

export async function signLinkRequest(
  key: RoomKey,
  ts: number,
  method: string,
  path: string,
  bodyObj?: unknown,
): Promise<LinkTransportReq> {
  const nonce = randomBytes(16).toString('base64url');
  const body = bodyObj !== undefined ? JSON.stringify(bodyObj) : '';
  const sig = await key.sign(canonicalLinkRequest(method, path, sha256Base64url(body), ts, nonce));
  return {
    method,
    path,
    headers: {
      'x-bitten-room': key.fingerprint,
      'x-bitten-ts': String(ts),
      'x-bitten-nonce': nonce,
      'x-bitten-sig': sig,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body } : {}),
  };
}

/** 시각·1회용 nonce·서명 확인. 서명이 틀리면 연결을 broken으로(상대 열쇠가 바뀜). */
export async function verifyPeerSignature(
  { store, now }: { store: Store; now: () => number },
  {
    req,
    method,
    url,
    rawBody,
    fp,
    link,
  }: {
    req: IncomingMessage;
    method: string;
    url: URL;
    rawBody: Uint8Array;
    fp: string;
    link: LinkRecord;
  },
): Promise<void> {
  const ts = Number(headerOf(req, 'x-bitten-ts'));
  const nonce = headerOf(req, 'x-bitten-nonce');
  const sig = headerOf(req, 'x-bitten-sig');
  const nonceId = `${fp}:${nonce}`;
  const timing = linkRequestTimingVerdict(ts, store.linkNonces.get(nonceId)?.createdAt, now());
  if (timing !== 'ok') throw new HttpError(401, timing, timing);

  const canonical = canonicalLinkRequest(method, `${url.pathname}${url.search}`, sha256Base64url(rawBody), ts, nonce);
  if (!(await verifyWithRoomKey(canonical, sig, link.roomKey))) {
    store.links.save({ ...link, status: 'broken' });
    throw new HttpError(401, 'link.keyMismatch', 'link.keyMismatch');
  }

  const t = now();
  store.linkNonces.save({ id: nonceId, createdAt: t });
  for (const n of store.linkNonces.list()) if (t - n.createdAt >= LINK_NONCE_TTL_MS) store.linkNonces.remove(n.id);
}
