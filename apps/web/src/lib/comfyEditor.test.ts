import { expect, it } from 'vitest';
import { editorHref } from './comfyEditor';

it('wf_002_엔진이 host 기기 안이면 이 화면이 host에 닿은 이름으로 연다(이름이 다르면 ComfyUI가 403)', () => {
  const engine = 'http://127.0.0.1:8188';
  expect(editorHref(engine, 'http://localhost:5173/#workflow')).toBe('http://localhost:8188/');
  expect(editorHref(engine, 'https://desk.tail.ts.net/')).toBe('http://desk.tail.ts.net:8188/');
  expect(editorHref('http://gpu.tail.ts.net:8188', 'https://desk.tail.ts.net/')).toBe('http://gpu.tail.ts.net:8188/');
});
