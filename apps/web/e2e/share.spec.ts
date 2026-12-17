import { expect, test } from '@playwright/test';

// share_002_settings_wired (SHARE-001 흐름 + SHARE-014 기기 공유 링크·초대 QR, 1회용·기억은 host 단위·SHARE-001.feature·share_002_trust_remembered가 맡는다): 설정에서 켜기·공개·초대(실제 /api/share) → 참여자가 링크 → 이름 → 만들기 → 갤러리.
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
  const wf = await request.post(`/api/workflows/imports?name=share-${tag}.json`, { data: GRAPH });
  expect(wf.ok()).toBe(true);
  const name = `같이 쓰기 ${tag}`;
  const custom = await request.post('/api/customs', {
    data: { workflow: (await wf.json()).id, name, exposed: ['5.text'] },
  });
  expect(custom.ok()).toBe(true);

  await page.goto('/#settings/share');
  // 공유 host의 앞 검사가 켜 둔 채일 수 있다: 누르기는 끄기가 되므로 상태를 보고 켠다(순서 무관).
  const on = page.getByRole('switch', { name: '함께 쓰기 켜기' });
  if ((await on.getAttribute('aria-checked')) !== 'true') await on.click();
  await expect(on).toHaveAttribute('aria-checked', 'true');
  // SHARE-001 13: 친구 Grub 자리는 방장 도우미가 꺼져 있으면 켜러 가는 길만 보인다.
  await expect(page.getByText('친구도 Grub 쓰기')).toBeVisible();
  await page.getByRole('checkbox', { name: new RegExp(name) }).click();
  await page.getByRole('checkbox', { name: /가족·믿는 지인/ }).click();
  // SHARE-014: 이 PC 기기 공유 링크를 붙여 넣으면(host 저장) 공유 단계가 끝난다. 잘못된 링크는 저장 단추가 잠긴다.
  const field = page.getByRole('textbox', { name: '기기 공유 링크' });
  await field.fill('https://example.com/x');
  await expect(page.getByText('Tailscale 공유 링크(https://login.tailscale.com/…)만 가능')).toBeVisible();
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled();
  const device = `https://login.tailscale.com/admin/invite/e2e${tag}`;
  await field.fill(device);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '기기 공유 링크' })).toHaveCount(0); // 끝난 단계는 접힌다
  await page.getByRole('button', { name: '초대 링크 만들기' }).click();
  // 초대 한 장: ① 이 PC 공유 받기 ② bitten 참여, 각각 QR·복사. 「한 번에 복사」는 두 링크를 순서대로 담는다.
  await expect(page.getByRole('img', { name: '이 PC 공유 받기 QR 코드' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'bitten 참여 QR 코드' })).toBeVisible();
  await page.waitForTimeout(400); // 펼침 전환이 끝난 화면을 남긴다
  await page.locator('section[aria-label="초대"]').screenshot({ path: 'test-results/share-012-invite.png' });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: '한 번에 복사' }).click();
  const all = await page.evaluate(() => navigator.clipboard.readText());
  expect(all).toContain(`1) 이 PC 공유 받기: ${device}`);
  expect(all).toMatch(/2\) bitten 참여: .*#join\//);
  const link = (await page.getByText(/#join\//).textContent())?.trim() ?? '';
  expect(link).toMatch(/#join\/[\w-]{16,}$/);
  // 링크 주소는 가짜 host의 tailnet 주소다: 같은 초대를 이 e2e 서버에서 연다.
  const local = `/${new URL(link).hash}`;

  const guest = await browser.newContext({ locale: 'ko-KR' });
  const member = await guest.newPage();
  await member.goto(local);
  // SHARE-005: 닉네임·비밀번호 → 복구 비밀번호 보관 확인 → 들어가기.
  await member.getByRole('textbox', { name: '닉네임' }).fill('민지');
  await member.getByLabel('비밀번호', { exact: true }).fill('minji-pass');
  await member.getByRole('button', { name: '다음' }).click();
  await member.getByRole('switch', { name: '복구 비밀번호를 적어 두거나 저장함' }).click();
  await member
    .getByRole('switch', { name: '비밀번호와 복구 비밀번호를 잃으면 계정과 그림을 다시 찾을 수 없음' })
    .click();
  await member.getByRole('button', { name: '들어가기' }).click();
  // 참여자 홈은 방장 홈과 같은 화면(SHARE-003).
  await expect(member.getByRole('heading', { name: '홈', exact: true })).toBeVisible();
  await expect(member).not.toHaveURL(/#join/);
  // 참여자 설치 배너: 방장 PC 안내('휴대폰·노트북에서 앱으로')가 아니라 이 기기 설치 안내가 뜨고, 누르면 설정 탭으로 이동한다.
  await member.evaluate(() => localStorage.removeItem('bitten-install-guide'));
  await member.reload();
  await expect(member.getByRole('heading', { name: '홈', exact: true })).toBeVisible();
  await expect(member.getByText('앱으로 설치')).toBeVisible();
  await expect(member.getByText('휴대폰·노트북에서 앱으로')).toHaveCount(0);
  await member.getByRole('button', { name: '안내 보기' }).click();
  await expect(member.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(member.getByText('서버 PC')).toHaveCount(0);
  await expect(member.getByText('앱 설치', { exact: true }).first()).toBeVisible();
  // SHARE-014 8: 받은 쪽도 되돌려 초대하는 길이 설정에 있다.
  await expect(member.getByText('내 PC도 열기').first()).toBeVisible();
  await expect(member.getByRole('button', { name: '안내 보기' })).toHaveCount(0);
  await member.getByRole('button', { name: '홈' }).click();
  await expect(member.getByRole('heading', { name: '홈', exact: true })).toBeVisible();
  // 방장 홈과 같은 커스텀 칸: 이름은 사람 말(프롬프트), 실행 단추도 같다.
  await member.getByRole('textbox', { name: '프롬프트' }).fill(`참여자 그림 ${tag}`);
  await member.getByRole('button', { name: '실행' }).click();
  // 방장 홈처럼 끝난 그림이 홈에 뜨고(이 기기에서 푼 봉인본), 누르면 갤러리로 간다.
  // 그림 이름·결과 아래 줄은 이 기기에서 푼 실행 값의 프롬프트(SHARE-008).
  const made = member.getByRole('img', { name: `참여자 그림 ${tag}` }).first();
  await expect(made).toBeVisible({ timeout: 20_000 });
  await expect(member.getByTestId('home-used')).toHaveText(`방금 쓴 프롬프트 · 참여자 그림 ${tag}`);
  // 폴링이 타일을 다시 그리는 순간의 누르기는 놓칠 수 있다: 갤러리가 뜰 때까지 다시 누른다.
  await expect(async () => {
    await made.click();
    await expect(member.getByRole('heading', { level: 1, name: '갤러리' })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });

  // SHARE-006 · ADR-0028 · GAL-001 5: 방장과 같은 입구 — 고르기에서 한 장 → 피드에 올리기(그림 바이트는 protobuf 본문) → 피드에 뜬다.
  await member.getByRole('button', { name: '선택' }).click();
  await member
    .getByRole('img', { name: `참여자 그림 ${tag}` })
    .first()
    .click();
  await member.getByRole('button', { name: '피드에 올리기' }).click();
  await member.getByRole('switch', { name: '방 사람 모두와 방장이 볼 수 있음에 동의' }).click();
  const sent = member.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/gallery'));
  await member.getByRole('button', { name: '피드에 올리기' }).last().click();
  expect((await sent).headers()['content-type']).toBe('application/x-protobuf');
  // SHARE-013: 피드 글은 작성자 이름(내 글은 「나」)으로 묶인 글 카드, 그림은 그 안의 첨부.
  const shared = member.getByRole('article', { name: '나' }).locator('img').first();
  await expect(shared).toBeVisible({ timeout: 10_000 });
  // 올린 바이트가 그대로 돌아와 그림으로 풀린다(깨진 그림이면 0).
  await expect.poll(() => shared.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  await member.waitForTimeout(600); // 나타나기 전환이 끝난 화면을 남긴다
  await member.screenshot({ path: 'test-results/share-006-published.png' });

  // GAL-001 6 실제 host: 참여자도 방장과 같은 뷰어로 즐겨찾기·휴지통, 휴지통 화면에서 복구.
  await member.getByRole('radio', { name: '전체' }).click();
  await member
    .getByRole('img', { name: `참여자 그림 ${tag}` })
    .first()
    .click();
  const viewer = member.getByRole('dialog');
  await viewer.getByRole('button', { name: '즐겨찾기', exact: true }).click();
  await expect(viewer.getByRole('button', { name: '즐겨찾기 해제' })).toBeVisible();
  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  await expect(member.getByText('1장 휴지통으로 옮김')).toBeVisible();
  await member.getByRole('radio', { name: '휴지통' }).click();
  await member
    .getByRole('img', { name: `참여자 그림 ${tag}` })
    .first()
    .click();
  await member.getByRole('button', { name: '복구', exact: true }).click();
  await expect(member.getByText('1장 복구함')).toBeVisible();
  await member.getByRole('radio', { name: '즐겨찾기' }).click();
  await expect(member.getByRole('img', { name: `참여자 그림 ${tag}` }).first()).toBeVisible();

  // SHARE-011 실제 host: 방장이 메시지를 한 번도 열지 않았어도 참여자가 방장에게 보내고, 방장은 풀어 읽고 답한다.
  await member.goto(`/#gallery/dm%2Fhost`);
  const box = member.getByRole('textbox', { name: '메시지 보내기…' });
  await box.fill(`안녕 방장 ${tag}`);
  await box.press('Enter');
  await expect(member.getByText(`안녕 방장 ${tag}`)).toBeVisible();
  // 말풍선은 바로 보이고(보낼 글함), host에 닿으면 「보내는 중」이 걷힌다.
  await expect(member.getByText('보내는 중')).toHaveCount(0, { timeout: 10_000 });
  await expect(member.getByRole('alert')).toHaveCount(0);
  await page.goto('/#gallery/dm');
  await expect(page.getByText(`안녕 방장 ${tag}`)).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: /민지/ }).first().click();
  const reply = page.getByRole('textbox', { name: '메시지 보내기…' });
  await reply.fill(`반가워 ${tag}`);
  await reply.press('Enter');
  await expect(page.getByText(`반가워 ${tag}`)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // 열어 둔 대화에 새로고침 없이 들어온다.
  await expect(member.getByText(`반가워 ${tag}`)).toBeVisible({ timeout: 15_000 });

  // 끄고 정리: 다른 @global 테스트에 영향 없게.
  await request.put('/api/share/device-link', { data: { url: '' } });
  await request.put('/api/share/enabled', { data: { enabled: false } });
  await guest.close();
});
