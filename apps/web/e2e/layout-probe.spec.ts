import { expect, test } from '@playwright/test';
import { layoutFaults } from './support/layout-probe';

// UI-007: 검사 자체의 검사. 규칙마다 일부러 깨뜨린 화면을 잡고, 멀쩡한 화면은 통과시킨다.
const LONG = 'wan2.2_i2v_A14B_high_noise_'.repeat(12);
const BROKEN: [rule: string, html: string][] = [
  [
    '가로 스크롤',
    `<div style="overflow-y:auto;width:200px;height:90px"><p style="white-space:nowrap">${LONG}</p></div>`,
  ],
  ['가로 스크롤', '<div style="width:900px;height:20px"></div>'],
  ['화면 밖 조작 칸', '<div style="width:200px;overflow:hidden"><button style="margin-left:300px">삭제</button></div>'],
  ['화면 밖 글자', '<p style="position:fixed;left:-30px;margin:0">가려진 글자</p>'],
  ['글자 잘림', `<div style="width:120px;overflow:hidden"><p style="white-space:nowrap">${LONG}</p></div>`],
  ['칸 잘림', '<div style="width:100px;overflow:hidden"><div style="width:160px">생성 중</div></div>'],
  ['버튼 글자 줄바꿈', '<button style="width:60px;padding:0">다시 연결 하기</button>'],
  ['글자가 세로로 쪼개짐', '<h1 style="width:20px;font-size:20px;word-break:break-all">워크플로</h1>'],
  ['여백 부족', '<div style="width:160px;border:1px solid;border-radius:12px">글자가 벽에 붙음</div>'],
  [
    '버튼 겹침',
    '<div><button style="width:80px">하나</button><button style="width:80px;margin-left:-40px">둘</button></div>',
  ],
  [
    '시트 정렬 어긋남',
    '<div role="dialog" style="width:300px"><input class="well" style="width:260px"><footer><button style="width:290px">확인</button></footer></div>',
  ],
  ['열자마자 초점 테두리', '<div role="dialog"><button autofocus style="padding:20px">닫기</button></div>'],
];
for (const [i, [rule, html]] of BROKEN.entries())
  test(`ui_007_probe 잡는다: ${rule} #${i + 1}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.setContent(`<!doctype html><body>${html}</body>`);
    if (rule === '열자마자 초점 테두리') await page.locator('button').focus();
    expect((await layoutFaults(page)).filter((f) => f.startsWith(rule))).not.toEqual([]);
  });

test('ui_007_probe 멀쩡한 화면은 통과시킨다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.setContent(`<!doctype html><body><h1>워크플로</h1><p style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${LONG}</p>
    <div class="b-scroll-x" style="overflow-x:auto"><p style="white-space:nowrap">${LONG}</p></div>
    <div style="padding:16px;border:1px solid;border-radius:12px"><button>저장</button> <button>취소</button></div>
    <div role="dialog" style="width:300px"><section style="padding:14px;border:1px solid;border-radius:12px"><input class="search" style="width:100%;box-sizing:border-box"></section>
      <footer><button style="width:100%">확인</button></footer></div></body>`);
  expect(await layoutFaults(page)).toEqual([]);
});
