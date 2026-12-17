// ISS-001 · 결제 대행 웹훅 서명 검증 및 주문 변환
import { createHmac, timingSafeEqual } from 'node:crypto';

export type LicenseOrderResult = { orderId: string; email: string; plan: 'pro' } | { ignore: string };

const HEX_SHA256 = /^[0-9a-fA-F]{64}$/;
const DIGITS = /^\d+$/;

function parseSignatureHeader(header: string): { ts: number; h1: string } | null {
  let tsRaw: string | undefined;
  let h1: string | undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 'ts') tsRaw = val;
    else if (key === 'h1') h1 = val;
  }
  if (!tsRaw || !h1 || !DIGITS.test(tsRaw) || !HEX_SHA256.test(h1)) return null;
  const ts = Number(tsRaw);
  if (!Number.isSafeInteger(ts)) return null;
  return { ts, h1 };
}

export function verifyWebhookSignature(
  rawBody: string,
  header: string,
  secret: string,
  nowSec: number,
  toleranceSec = 300,
): boolean {
  if (!secret || !Number.isFinite(nowSec) || toleranceSec < 0) return false;
  const parsed = parseSignatureHeader(header);
  if (!parsed) return false;
  if (Math.abs(nowSec - parsed.ts) > toleranceSec) return false;

  const expected = createHmac('sha256', secret).update(`${parsed.ts}:${rawBody}`).digest();
  const actual = Buffer.from(parsed.h1, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export function toLicenseOrder(event: unknown): LicenseOrderResult {
  const root = asRecord(event);
  if (!root) return { ignore: 'invalid-event' };

  const eventType = root.event_type;
  if (eventType !== 'transaction.completed') {
    return { ignore: typeof eventType === 'string' && eventType.length > 0 ? eventType : 'missing-event-type' };
  }

  const data = asRecord(root.data);
  if (!data) return { ignore: 'missing-data' };

  const orderId = nonEmptyString(data.id);
  const customer = asRecord(data.customer);
  const customData = asRecord(data.custom_data);
  const email = nonEmptyString(customer?.email) ?? nonEmptyString(customData?.email);

  if (!orderId || !email) return { ignore: 'missing-fields' };
  return { orderId, email, plan: 'pro' };
}
