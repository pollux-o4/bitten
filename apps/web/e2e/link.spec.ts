import { expect, test } from '@playwright/test';

// SHARE-018 · HOST-007: 연결된 방은 화면 하나에 — 홈 실행 목록의 방 표지, 방 전환 없는 실행, 설정 자원의 상대 GPU.
// 상대 방 응답만 가로챈다(두 번째 host 없이). 내 host·화면은 실제.
const LINK = {
  id: 'l-narae',
  name: '나래 방',
  fingerprint: 'a'.repeat(43),
  safetyNumber: '123456789012345678901234567890',
  status: 'active',
  createdAt: 1,
  quota: { maxQueued: 2 },
  runs: 0,
  gpuMin: 0,
  published: [],
  membersMayUse: false,
  reachable: true,
};

test('share_018_e2e_one_surface 연결된 방 워크플로를 방 전환 없이 실행하고 그 방 GPU를 내 자원 옆에서 본다', async ({
  page,
}) => {
  let ran: unknown;
  await page.route('**/api/share/links', (r) => r.fulfill({ json: [LINK] }));
  await page.route('**/api/share/links/l-narae/workflows', (r) =>
    r.fulfill({ json: [{ id: 'wf-1', name: '풍경', exposed: [], output: 'image', waiting: 0 }] }),
  );
  await page.route('**/api/share/links/l-narae/resources', (r) =>
    r.fulfill({ json: [{ gpu: 'Tesla T4', vram: { used: 4, total: 15 }, state: 'up', queue: 1 }] }),
  );
  await page.route('**/api/share/links/l-narae/runs', (r) => {
    ran = r.request().postDataJSON();
    return r.fulfill({ status: 202, json: [] });
  });

  await page.goto('/');
  const chip = page.getByTestId('linked-workflow-chip');
  await expect(chip).toContainText('풍경');
  await expect(chip).toContainText('나래 방');
  await chip.click();
  const before = page.url();
  await page.getByTestId('linked-run-btn').click();
  await expect.poll(() => ran).toEqual({ workflowId: 'wf-1', values: {} });
  expect(page.url()).toBe(before);

  await page.goto('/#settings/engine');
  const room = page.getByRole('region', { name: '나래 방' });
  await expect(room).toContainText('Tesla T4');
  await expect(room).toContainText('대기 1');
});
