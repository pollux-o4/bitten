import { expect, it } from 'vitest';
import { nodesVersion } from './nodes-version.ts';
import type { ObjectInfo } from './object-info.ts';

const info = (files: string[], type = 'INT'): ObjectInfo => ({
  A: { input: { required: { file: [files, {}], n: [type, {}] } }, output: [], output_name: [] },
});

it('wf_002_노드 정의의 판은 파일 목록이 늘어도 그대로고 입력 종류·확장이 바뀌면 달라진다', async () => {
  const base = await nodesVersion(info(['a.png']), []);
  expect(await nodesVersion(info(['a.png', 'b.png']), [])).toBe(base);
  expect(await nodesVersion(info(['a.png'], 'FLOAT'), [])).not.toBe(base);
  expect(await nodesVersion(info(['a.png']), [['ext.js']])).not.toBe(base);
});
