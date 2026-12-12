import { expect, test } from '@playwright/test';

// share_002_settings_wired (SHARE-001 흐름): 설정에서 켜기·공개·초대(실제 /api/share) → 참여자가 링크 → 이름 → 만들기 → 내가 만든 그림.
// 함께 쓰기 켜기는 공유 host 전체를 바꾸므로 @global.
const GRAPH = {
  '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: '기본' } },
  '8': { class_type: 'KSampler', inputs: { model: ['1', 0], positive: ['5', 0], seed: 1, steps: 8, cfg: 1 } },
  '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' } },
};

test('share_002_settings_wired 설정에서 켜고 만든 초대 링크로 들어온 참여자가 공개 워크플로로 만든 그림을 본다', {
  tag: '@global',
}, async ({ page, browser, request }) => {
  const tag = `${Date.now()}`;
  const wf = await request.post(`/api/workflows/import?name=share-${tag}.json`, { data: GRAPH });
  expect(wf.ok()).toBe(true);
  const name = `같이 쓰기 ${tag}`;
  const custom = await request.post('/api/customs', {
    data: { workflow: (await wf.json()).id, name, exposed: ['5.text'] },
  });
  expect(custom.ok()).toBe(true);

  await page.goto('/#settings');
  await page.getByRole('switch', { name: '함께 쓰기 켜기' }).click();
  await page.getByRole('checkbox', { name: new RegExp(name) }).click();
  await page.getByRole('checkbox', { name: /가족·믿는 지인/ }).click();
  await page.getByRole('button', { name: '초대 링크 만들기' }).click();
  const link = (await page.getByText(/#join\//).textContent())?.trim() ?? '';
  expect(link).toMatch(/#join\/[\w-]{16,}$/);
  // 링크 주소는 가짜 host의 tailnet 주소다: 같은 초대를 이 e2e 서버에서 연다.
  const local = `/${new URL(link).hash}`;

  // share_002_trust_remembered: 고른 수준은 다시 열어도 남는다.
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /가족·믿는 지인/ })).toBeChecked();

  const guest = await browser.newContext({ locale: 'ko-KR' });
  const member = await guest.newPage();
  await member.goto(local);
  await member.getByRole('textbox', { name: '뭐라고 불러 드릴까요?' }).fill('민지');
  await member.getByRole('button', { name: '들어가기' }).click();
  await expect(member.getByRole('heading', { name: /민지님/ })).toBeVisible();
  await expect(member).not.toHaveURL(/#join/);
  await member.getByRole('textbox', { name: '5.text' }).fill(`참여자 그림 ${tag}`);
  await member.getByRole('button', { name: '만들기' }).click();
  await expect(member.getByRole('heading', { name: '내가 만든 그림' })).toBeVisible();
  await expect(member.locator(`img[alt="참여자 그림 ${tag}"]`).first()).toBeVisible({ timeout: 15_000 });

  // 1회용: 같은 링크를 다시 쓰면 막힌다.
  const again = await browser.newContext({ locale: 'ko-KR' });
  const late = await again.newPage();
  await late.goto(local);
  await late.getByRole('textbox', { name: '뭐라고 불러 드릴까요?' }).fill('늦은 사람');
  await late.getByRole('button', { name: '들어가기' }).click();
  await expect(late.getByText('이 초대 링크는 더 이상 사용 불가')).toBeVisible();

  // 끄고 정리: 다른 @global 테스트에 영향 없게.
  await request.put('/api/share/enabled', { data: { enabled: false } });
  await guest.close();
  await again.close();
});
