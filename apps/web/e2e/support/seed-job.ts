// 테스트 데이터: 프롬프트 하나짜리 워크플로를 가짜 엔진에 올려 실행한다(ADR-0005: 생성 = 워크플로 실행).
import type { APIRequestContext } from '@playwright/test';

export async function seedJob(request: APIRequestContext, prompt: string): Promise<void> {
  const graph = {
    '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: prompt } },
    '8': { class_type: 'KSampler', inputs: { model: ['1', 0], positive: ['5', 0], seed: 1, steps: 8, cfg: 1 } },
    '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' } },
  };
  const name = `seed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
  const imported = await request.post(`/api/workflows/imports?name=${encodeURIComponent(name)}`, {
    headers: { 'content-type': 'application/json' },
    data: Buffer.from(JSON.stringify(graph)),
  });
  if (!imported.ok()) throw new Error(`workflow import failed: ${imported.status()}`);
  const { id } = (await imported.json()) as { id: string };
  const res = await request.post(`/api/workflows/${encodeURIComponent(id)}/runs`, { data: {} });
  if (!res.ok()) throw new Error(`workflow run failed: ${res.status()}`);
}
