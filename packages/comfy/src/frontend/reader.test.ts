import { describe, expect, it, vi } from 'vitest';
import type { Chrome, ChromePage } from './chrome.ts';
import { createFrontendReader, type ReadRequest } from './reader.ts';

const READING = { prompt: {}, notes: [], widgets: {}, shape: [], special: [] };
const req = (over: Partial<ReadRequest> = {}): ReadRequest => ({
  url: 'http://e',
  version: 'v1',
  workflow: { nodes: [] },
  values: {},
  ...over,
});

/** 가짜 브라우저: 읽기(read) 호출만 answer가 정하고 나머지는 준비된 화면인 척한다. */
function browser(answer: () => string | Promise<string>) {
  const log: string[] = [];
  const launch = async (): Promise<Chrome> => {
    log.push('launch');
    let closed = false;
    return {
      get closed() {
        return closed;
      },
      async openPage(url): Promise<ChromePage> {
        log.push(`open ${url}`);
        return {
          get closed() {
            return closed;
          },
          evaluate: async <T>(code: string) => (code.startsWith('window.bittenPage.read') ? await answer() : true) as T,
          close: async () => void log.push('close page'),
        };
      },
      async close() {
        closed = true;
        log.push('close');
      },
    };
  };
  return { launch, log };
}

describe('ADR-0009 ComfyUI 화면 읽기', () => {
  it('wf_002_처음 물을 때 브라우저를 켜고 같은 화면을 이어 쓰며, 노드 정의가 바뀌면 화면을 새로 연다', async () => {
    const { launch, log } = browser(() => JSON.stringify(READING));
    const reader = createFrontendReader({ launch });
    expect(log).toEqual([]);
    await Promise.all([reader.read(req()), reader.read(req())]);
    expect(log).toEqual(['launch', 'open http://e/']);
    await reader.read(req({ version: 'v2' }));
    expect(log).toEqual(['launch', 'open http://e/', 'close page', 'open http://e/']);
    await reader.close();
    await expect(reader.read(req())).rejects.toThrow('reader closed');
  });

  it('wf_002_읽다가 브라우저가 죽으면 다시 켜서 한 번 더 읽고, 또 실패하면 알린 뒤 다음 요청은 새로 시작한다', async () => {
    let failures = 1;
    const { launch, log } = browser(() => {
      if (failures-- > 0) throw new Error('browser closed');
      return JSON.stringify(READING);
    });
    const reader = createFrontendReader({ launch });
    expect(await reader.read(req())).toEqual(READING);
    expect(log.filter((x) => x === 'launch')).toHaveLength(2);
    failures = 2;
    await expect(reader.read(req())).rejects.toThrow('browser closed');
    expect(await reader.read(req())).toEqual(READING);
    await reader.close();
  });

  it('wf_002_한동안 안 쓰면 브라우저를 닫는다', async () => {
    const { launch, log } = browser(() => JSON.stringify(READING));
    const reader = createFrontendReader({ launch, idleMs: 5 });
    await reader.read(req());
    await vi.waitFor(() => expect(log.at(-1)).toBe('close'));
    await reader.read(req());
    expect(log.filter((x) => x === 'launch')).toHaveLength(2);
    await reader.close();
  });
});
