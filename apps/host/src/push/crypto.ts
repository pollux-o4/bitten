// NOTI-002: RFC 8291(aes128gcm) 웹 푸시 페이로드 암호화와 해시·인코딩 도우미.
import { createCipheriv, createECDH, createHash, hkdfSync, randomBytes } from 'node:crypto';

export function b64uEncode(buf: Uint8Array): string {
  return Buffer.from(buf).toString('base64url');
}

export function b64uDecode(str: string): Uint8Array {
  return new Uint8Array(Buffer.from(str, 'base64url'));
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

export function sha256B64u(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('base64url');
}

export interface EncryptWebPushInput {
  p256dh: string;
  auth: string;
  plaintext: Uint8Array;
  salt?: Uint8Array;
  localPrivateKey?: Uint8Array;
}

const RECORD_SIZE = 4096;

/** RFC 8291 + RFC 8188 aes128gcm 암호화. */
export function encryptWebPush(input: EncryptWebPushInput): Uint8Array {
  const uaPub = b64uDecode(input.p256dh);
  const authSecret = b64uDecode(input.auth);
  const salt = input.salt ?? new Uint8Array(randomBytes(16));

  const ecdh = createECDH('prime256v1');
  if (input.localPrivateKey) {
    ecdh.setPrivateKey(input.localPrivateKey);
  } else {
    ecdh.generateKeys();
  }
  const asPub = new Uint8Array(ecdh.getPublicKey());
  const sharedSecret = ecdh.computeSecret(uaPub);

  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'), uaPub, asPub]);
  const ikm = new Uint8Array(hkdfSync('sha256', sharedSecret, authSecret, keyInfo, 32));

  const cek = new Uint8Array(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16));
  const nonce = new Uint8Array(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12));

  const padded = Buffer.concat([input.plaintext, Buffer.from([0x02])]);
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(21 + asPub.length);
  Buffer.from(salt).copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(asPub.length, 20);
  Buffer.from(asPub).copy(header, 21);

  return new Uint8Array(Buffer.concat([header, ciphertext]));
}
