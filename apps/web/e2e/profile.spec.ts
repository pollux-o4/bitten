import { expect, type Page, test } from '@playwright/test';

// SHARE-009 화면 흐름: 피드 → 사람 → 프로필 → 그림 상세 → 폰 '뒤로'로 피드. 내 프로필 편집·저장 탭.
// 가짜 host(Storybook 미리보기 서버)의 서클 시나리오를 쓴다(공유 host 상태를 바꾸지 않는다).
const STORYBOOK = `http://127.0.0.1:${Number(process.env.BITTEN_E2E_PORT ?? 5311) + 3}`;
const story = (page: Page, id: string) =>
  page.goto(`${STORYBOOK}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);

test('share_009_e2e_visit 서클에서 사람 스토리의 이름을 누르면 프로필, 그림은 상세로 열리고 뒤로 가면 피드다', async ({
  page,
}) => {
  await story(page, 'app-공통-피드--circle');
  const circle = page.getByRole('list', { name: '서클' });
  // 글이 있는 사람은 스토리 보기부터(SHARE-015): 머리의 이름으로 프로필.
  await circle.getByRole('button', { name: '지수' }).click();
  await page.getByRole('dialog', { name: '지수님의 소식' }).getByRole('button', { name: '프로필 보기' }).click();
  const profile = page.getByRole('region', { name: '지수' });
  await expect(profile.getByText('네온·비·필름 그레인 좋아함')).toBeVisible();
  await expect(page).toHaveURL(/\/gallery\/authors\//);
  // 남의 프로필엔 편집·저장 탭이 없다.
  await expect(profile.getByRole('button', { name: '프로필 편집' })).toHaveCount(0);
  await profile.locator('.cell').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: '닫기' }).click();
  await page.goBack();
  await expect(circle).toBeVisible();
  await expect(profile).toHaveCount(0);
});

test('share_009_e2e_edit 내 프로필에서 소개를 고쳐 저장하고, 책갈피한 그림은 저장 탭에 모인다 @layout', async ({
  page,
}) => {
  await story(page, 'app-공통-피드--circle');
  await page.getByRole('button', { name: '저장' }).first().click();
  await page.getByRole('list', { name: '서클' }).getByRole('button', { name: '민지' }).click();
  const me = page.getByRole('region', { name: '민지' });
  await me.getByRole('radio', { name: '저장' }).click();
  await expect(me.locator('.cell')).toHaveCount(1);

  await me.getByRole('button', { name: '프로필 편집' }).click();
  const sheet = page.getByRole('dialog');
  // 시트는 피드 하단 바보다 위: 저장 버튼 가운데를 누르면 버튼 자신이 받는다.
  const save = sheet.getByRole('button', { name: '저장' });
  // 올라오는 동안은 위치가 바뀌므로 자리 잡을 때까지 다시 잰다.
  await expect
    .poll(() =>
      save.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return el.contains(top);
      }),
    )
    .toBe(true);
  await expect(sheet.getByRole('button', { name: '갤러리에서' })).toBeVisible();
  await sheet.getByRole('button', { name: '갤러리에서' }).click();
  await sheet.getByRole('button', { name: '프로필 편집으로' }).click();
  const bio = sheet.getByRole('textbox', { name: '소개' });
  await bio.fill('가'.repeat(81));
  await expect(sheet.getByRole('button', { name: '저장' })).toBeDisabled();
  await bio.fill('새 소개');
  await sheet.getByRole('button', { name: '저장' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(me.getByText('새 소개')).toBeVisible();
  // 가짜 host가 기억한 값을 되돌린다(다른 테스트·스토리가 같은 서버를 쓴다).
  await page.request.patch(`${STORYBOOK}/api/member/profiles/me`, { data: { bio: '노을 수집가 · 매일 한 장' } });
});
