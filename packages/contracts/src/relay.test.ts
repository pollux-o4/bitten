import { describe, expect, it } from 'vitest';
import {
  createRequestTable,
  decodeFrame,
  encodeFrame,
  MAX_RELAY_FRAME_BYTES,
  type RelayFrame,
  stripHopHeaders,
} from './relay.ts';

describe('RELAY-001 outbound tunnel protocol', () => {
  it('relay_001_frame_roundtrip_preserves_all_frame_types_and_body', () => {
    const reqBody = new Uint8Array([0x00, 0x01, 0x89, 0x50, 0x4e, 0x47]);
    const resBody = new Uint8Array([0x7b, 0x7d]);
    const frames: RelayFrame[] = [
      {
        t: 'req',
        id: 1,
        method: 'POST',
        path: '/api/jobs?limit=10',
        headers: [
          ['content-type', 'application/octet-stream'],
          ['cookie', 'bitten_session=abc'],
        ],
        body: reqBody,
      },
      {
        t: 'res',
        id: 1,
        status: 200,
        headers: [['content-type', 'application/json']],
        body: resBody,
      },
      {
        t: 'req',
        id: 2,
        method: 'GET',
        path: '/api/health',
        headers: [],
      },
      { t: 'ping' },
      { t: 'pong' },
    ];

    for (const frame of frames) {
      const encoded = encodeFrame(frame);
      const decoded = decodeFrame(encoded);
      expect(decoded).toEqual(frame);
    }
  });

  it('relay_001_decode_rejects_frame_exceeding_8mib', () => {
    const oversized = new Uint8Array(MAX_RELAY_FRAME_BYTES + 1);
    const decoded = decodeFrame(oversized);
    expect('error' in decoded).toBe(true);
  });

  it('relay_001_decode_rejects_broken_or_truncated_input', () => {
    const brokenInputs: Uint8Array[] = [
      new Uint8Array([]),
      new Uint8Array([0, 0, 1]),
      new Uint8Array([0, 0, 0, 50, 0x7b, 0x7d]),
      new Uint8Array([0, 0, 0, 3, 0xff, 0xfe, 0xfd]),
      new Uint8Array([0, 0, 0, 2, 0x7b, 0x7d]),
    ];

    for (const input of brokenInputs) {
      const decoded = decodeFrame(input);
      expect('error' in decoded).toBe(true);
    }
  });

  it('relay_001_strip_hop_headers_removes_hop_by_hop_and_keeps_cookie', () => {
    const input: [string, string][] = [
      ['Connection', 'keep-alive'],
      ['Keep-Alive', 'timeout=5'],
      ['Transfer-Encoding', 'chunked'],
      ['Upgrade', 'websocket'],
      ['Proxy-Authorization', 'Basic secret'],
      ['Proxy-Connection', 'keep-alive'],
      ['TE', 'trailers'],
      ['Trailer', 'Expires'],
      ['Cookie', 'bitten_session=xyz'],
      ['Content-Type', 'application/json'],
    ];

    expect(stripHopHeaders(input)).toEqual([
      ['Cookie', 'bitten_session=xyz'],
      ['Content-Type', 'application/json'],
    ]);
  });

  it('relay_001_request_table_enforces_limit_without_reusing_ids', () => {
    const table = createRequestTable();
    const opened: number[] = [];

    for (let i = 0; i < 64; i++) {
      const id = table.open();
      expect(id).toBe(i + 1);
      if (id !== undefined) opened.push(id);
    }

    expect(table.pending()).toBe(64);
    expect(table.open()).toBeUndefined();

    expect(table.settle(1, { t: 'pong' })).toBe(true);
    expect(table.pending()).toBe(63);

    const nextId = table.open();
    expect(nextId).toBe(65);
    expect(table.pending()).toBe(64);
    expect(table.open()).toBeUndefined();
  });
});
