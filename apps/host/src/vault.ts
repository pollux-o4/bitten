// GAL-003 · ADR-0008: 비밀 폴더. scrypt로 PIN·복구 비밀번호에서 키를 유도해 같은 데이터 키(AES-256-GCM)를 감싼다.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import type { VaultStatusDto } from '@bitten/contracts';
import { HttpError } from './jobs.ts';
import type { Store } from './store.ts';

const COOKIE_NAME = 'bitten-vault';
const SESSION_TTL_MS = 15 * 60 * 1000;
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 } as const;
const MAX_FREE_ATTEMPTS = 2;
const BASE_BACKOFF_MS = 1000;

export interface VaultBlobStore {
  save(id: string, bytes: Uint8Array): Promise<void>;
  read(id: string): Promise<Uint8Array | null>;
  remove(id: string): Promise<void>;
}

export function createFileVaultBlobStore(dir: string): VaultBlobStore {
  mkdirSync(dir, { recursive: true });
  return {
    save: (id, bytes) => writeFile(join(dir, `${id}.bin`), bytes),
    read: async (id) => {
      try {
        return new Uint8Array(await readFile(join(dir, `${id}.bin`)));
      } catch {
        return null;
      }
    },
    remove: async (id) => {
      await unlink(join(dir, `${id}.bin`)).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== 'ENOENT') throw e;
      });
    },
  };
}

export function createMemoryVaultBlobStore(): VaultBlobStore {
  const map = new Map<string, Uint8Array>();
  return {
    save: async (id, bytes) => void map.set(id, bytes),
    read: async (id) => map.get(id) ?? null,
    remove: async (id) => void map.delete(id),
  };
}

/** AES-256-GCM 암호화: [12B IV][16B AuthTag][Ciphertext]. */
export function encrypt(bytes: Uint8Array, key: Uint8Array): Uint8Array {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
  const tag = cipher.getAuthTag();
  return new Uint8Array(Buffer.concat([iv, tag, encrypted]));
}

/** AES-256-GCM 복호화. 키가 틀리거나 변조되면 예외를 던진다. */
export function decrypt(payload: Uint8Array, key: Uint8Array): Uint8Array {
  const buf = Buffer.from(payload);
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return new Uint8Array(Buffer.concat([decipher.update(ciphertext), decipher.final()]));
}

function deriveKey(secret: string, saltHex: string): Uint8Array {
  return new Uint8Array(scryptSync(secret, Buffer.from(saltHex, 'hex'), 32, SCRYPT_OPTS));
}

function wrapKey(dataKey: Uint8Array, secret: string): { salt: string; wrapped: string } {
  const salt = randomBytes(16).toString('hex');
  const kek = deriveKey(secret, salt);
  const wrapped = Buffer.from(encrypt(dataKey, kek)).toString('base64');
  return { salt, wrapped };
}

function unwrapKey(wrappedB64: string, saltHex: string, secret: string): Uint8Array | null {
  try {
    const kek = deriveKey(secret, saltHex);
    return decrypt(Buffer.from(wrappedB64, 'base64'), kek);
  } catch {
    return null;
  }
}

function parseCookieToken(req?: IncomingMessage): string | undefined {
  const raw = req?.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === COOKIE_NAME) return rest.join('=');
  }
  return undefined;
}

export interface VaultService {
  status(req?: IncomingMessage): VaultStatusDto;
  setup(pin: string, recovery: string): void;
  unlock(pin: string): { cookie: string };
  lock(req?: IncomingMessage): { cookie: string };
  resetPin(recovery: string, newPin: string): void;
  checkRecovery(recovery: string): boolean;
  isUnlocked(req?: IncomingMessage): boolean;
  getDataKey(req?: IncomingMessage): Uint8Array;
  blobs: VaultBlobStore;
}

export function createVaultService({
  store,
  blobs = createMemoryVaultBlobStore(),
  now = Date.now,
}: {
  store: Store;
  blobs?: VaultBlobStore;
  now?: () => number;
}): VaultService {
  const sessions = new Map<string, { dataKey: Uint8Array; expiresAt: number }>();

  const getConfig = () => store.vault.get('config');
  const getAttempts = () => store.vault.get('attempts') ?? { id: 'attempts', createdAt: 0, count: 0 };

  const checkRateLimit = () => {
    const attempts = getAttempts();
    if (attempts.retryAt !== undefined && now() < attempts.retryAt) {
      throw new HttpError(429, 'too many attempts', 'vault.tooManyAttempts');
    }
  };

  const recordFailure = () => {
    const attempts = getAttempts();
    const count = (attempts.count ?? 0) + 1;
    const retryAt =
      count > MAX_FREE_ATTEMPTS
        ? now() + BASE_BACKOFF_MS * 2 ** Math.min(count - MAX_FREE_ATTEMPTS - 1, 10)
        : undefined;
    store.vault.save({
      id: 'attempts',
      createdAt: attempts.createdAt || now(),
      count,
      ...(retryAt !== undefined ? { retryAt } : {}),
    });
    if (retryAt !== undefined) {
      throw new HttpError(429, 'too many attempts', 'vault.tooManyAttempts');
    }
  };

  const resetAttempts = () => {
    store.vault.save({ id: 'attempts', createdAt: now(), count: 0 });
  };

  const getSession = (req?: IncomingMessage) => {
    const token = parseCookieToken(req);
    if (!token) return undefined;
    const entry = sessions.get(token);
    if (!entry) return undefined;
    if (now() >= entry.expiresAt) {
      sessions.delete(token);
      return undefined;
    }
    return { token, ...entry };
  };

  const isUnlocked = (req?: IncomingMessage): boolean => getSession(req) !== undefined;

  return {
    blobs,

    status: (req) => {
      const configured = getConfig() !== undefined;
      const attempts = getAttempts();
      const retryAt = attempts.retryAt !== undefined && now() < attempts.retryAt ? attempts.retryAt : undefined;
      return {
        configured,
        unlocked: configured && isUnlocked(req),
        ...(retryAt !== undefined ? { retryAt } : {}),
      };
    },

    setup: (pin, recovery) => {
      if (getConfig()) {
        throw new HttpError(409, 'vault already configured', 'request.invalid');
      }
      const dataKey = randomBytes(32);
      const pinWrap = wrapKey(dataKey, pin);
      const recWrap = wrapKey(dataKey, recovery);
      store.vault.save({
        id: 'config',
        createdAt: now(),
        pinSalt: pinWrap.salt,
        pinWrappedKey: pinWrap.wrapped,
        recoverySalt: recWrap.salt,
        recoveryWrappedKey: recWrap.wrapped,
      });
      resetAttempts();
    },

    unlock: (pin) => {
      const cfg = getConfig();
      if (!cfg?.pinSalt || !cfg.pinWrappedKey) {
        throw new HttpError(404, 'vault not configured', 'vault.notConfigured');
      }
      checkRateLimit();
      const dataKey = unwrapKey(cfg.pinWrappedKey, cfg.pinSalt, pin);
      if (!dataKey) {
        recordFailure();
        throw new HttpError(401, 'wrong pin', 'vault.wrongPin');
      }
      resetAttempts();
      const token = randomBytes(24).toString('hex');
      sessions.set(token, { dataKey, expiresAt: now() + SESSION_TTL_MS });
      return {
        cookie: `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}`,
      };
    },

    lock: (req) => {
      const token = parseCookieToken(req);
      if (token) sessions.delete(token);
      return {
        cookie: `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`,
      };
    },

    resetPin: (recovery, newPin) => {
      const cfg = getConfig();
      if (!cfg?.recoverySalt || !cfg.recoveryWrappedKey) {
        throw new HttpError(404, 'vault not configured', 'vault.notConfigured');
      }
      checkRateLimit();
      const dataKey = unwrapKey(cfg.recoveryWrappedKey, cfg.recoverySalt, recovery);
      if (!dataKey) {
        recordFailure();
        throw new HttpError(401, 'wrong recovery code', 'vault.wrongRecovery');
      }
      resetAttempts();
      const pinWrap = wrapKey(dataKey, newPin);
      store.vault.save({
        ...cfg,
        pinSalt: pinWrap.salt,
        pinWrappedKey: pinWrap.wrapped,
      });
    },

    checkRecovery: (recovery) => {
      const cfg = getConfig();
      if (!cfg?.recoverySalt || !cfg.recoveryWrappedKey) {
        throw new HttpError(404, 'vault not configured', 'vault.notConfigured');
      }
      return unwrapKey(cfg.recoveryWrappedKey, cfg.recoverySalt, recovery) !== null;
    },

    isUnlocked,

    getDataKey: (req) => {
      const session = getSession(req);
      if (!session) throw new HttpError(404, 'vault locked', 'vault.locked');
      return session.dataKey;
    },
  };
}
