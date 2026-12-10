import type { Page } from '@playwright/test';

/** UI-007 화면 깨짐 규칙의 유일한 원본. 지금 보이는 화면에서 어긴 곳을 '규칙 · 칸 "글자"' 줄로 돌려준다. */
export const layoutFaults = (page: Page) =>
  page.evaluate(() => {
    const PX = 1;
    const TIGHT = 4;
    /** 일부러 옆으로 넘기거나 안에서 움직이는 칸. */
    const FREE = '.b-scroll-x, svg, canvas, [data-layout-free]';
    const faults = new Set<string>();
    const width = document.documentElement.clientWidth;
    const all = [...document.querySelectorAll<HTMLElement>('body *')].filter(
      (e) =>
        !e.closest(FREE) &&
        !e.closest('.sb-wrapper') &&
        e.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    );
    const label = (e: Element) => {
      const cls = typeof e.className === 'string' ? e.className.split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
      const text = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      return `${e.tagName.toLowerCase()}${cls && `.${cls}`} "${text}"`;
    };
    const add = (rule: string, e: Element) => faults.add(`${rule} · ${label(e)}`);

    if (document.documentElement.scrollWidth > width + PX) add('가로 스크롤', document.documentElement);

    for (const e of all) {
      const c = getComputedStyle(e);
      // 1. 가로 스크롤: 세로로 내리는 칸은 옆으로 밀리지 않는다(숨긴 넘침도 내용이 잘린 것이다).
      if (/auto|scroll/.test(c.overflowY) && c.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + PX)
        add('가로 스크롤', e);

      // 2. 조작 칸은 화면 안에 다 있다.
      if (e.matches('button, input, textarea, select, [role=checkbox], [role=switch], [role=radio]')) {
        const b = e.getBoundingClientRect();
        // 화면에서 숨긴 입력(파일 고르기·스크린리더용)은 제외.
        if (b.width > 2 && b.height > 2 && (b.left < -PX || b.right > width + PX)) add('화면 밖 조작 칸', e);
      }

      // 3. 칸 잘림: 바탕이 있는 글자 칸은 감싼 칸 밖으로 나가 잘리지 않는다.
      const own = e.getBoundingClientRect();
      if (e.textContent?.trim() && own.width > 2)
        for (let p: HTMLElement | null = e; p && p !== document.body; p = p.parentElement) {
          const s = getComputedStyle(p);
          if (s.position === 'fixed') break; // 화면에 붙은 칸은 감싼 칸에 잘리지 않는다
          if (p === e || !/hidden|clip/.test(s.overflowX) || s.textOverflow === 'ellipsis') continue;
          const b = p.getBoundingClientRect();
          if (b.width > 2 && c.display !== 'inline' && (own.left < b.left - 2 || own.right > b.right + 2))
            add('칸 잘림', e);
          break;
        }

      // 글자: 화면에 그려진 줄의 실제 자리로 본다.
      const nodes = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      if (!nodes.length) continue;
      const range = document.createRange();
      range.setStart(nodes[0] as Node, 0);
      range.setEndAfter(nodes[nodes.length - 1] as Node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      if (!rects.length) continue;
      const left = Math.min(...rects.map((r) => r.left));
      let right = Math.max(...rects.map((r) => r.right));
      const lines = new Set(rects.map((r) => Math.round(r.top))).size;

      // 3. 글자 조각남: 글자가 하나뿐인 버튼은 한 줄, 글자 칸은 두 글자보다 넓다.
      const button = e.closest('button');
      if (button && lines > 1 && button.textContent?.trim() === e.textContent?.trim()) add('버튼 글자 줄바꿈', e);
      if (lines > 2 && (e.textContent?.trim().length ?? 0) > 3 && right - left < Number.parseFloat(c.fontSize) * 2.2)
        add('글자가 세로로 쪼개짐', e);

      // 4. 글자 잘림: 말줄임 없이 잘리면 안 된다.
      let ellipsis = false;
      for (let p: HTMLElement | null = e; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        const b = p.getBoundingClientRect();
        if (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') {
          ellipsis = true;
          right = Math.min(right, b.right); // 말줄임한 글자는 칸 끝까지만 보인다
        }
        if (b.width <= 2 || b.height <= 2) ellipsis = true; // 스크린리더 전용 글자
        if (!ellipsis && /hidden|clip|auto|scroll/.test(s.overflowX) && (left < b.left - PX || right > b.right + PX)) {
          add('글자 잘림', e);
          break;
        }
        if (s.position === 'fixed') break;
      }
      if (!ellipsis && (left < -PX || right > width + PX)) add('화면 밖 글자', e);

      // 5. 여백 부족: 테두리·바탕이 있는 둥근 칸에서 글자가 옆선에 붙지 않는다.
      for (let p: HTMLElement | null = e; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        const painted = s.backgroundColor !== 'rgba(0, 0, 0, 0)' || Number.parseFloat(s.borderLeftWidth) > 0;
        if (!painted || Number.parseFloat(s.borderTopLeftRadius) < 4) continue;
        const b = p.getBoundingClientRect();
        if (b.width > 2 && (left - b.left < TIGHT - 0.5 || b.right - right < TIGHT - 0.5) && left >= b.left - PX)
          add('여백 부족', e);
        break;
      }
    }

    // 시트: 폭을 다 쓰는 칸들은 양 끝이 맞고, 열자마자 버튼에 초점 테두리가 뜨지 않는다(되돌릴 수 없는 확인 창은 예외).
    for (const sheet of document.querySelectorAll<HTMLElement>('[role=dialog]')) {
      /** 테두리 있는 카드 안의 칸은 카드 안쪽 여백을 따른다(카드 자체가 맞춰야 할 칸이다). */
      const carded = (e: HTMLElement) => {
        for (let p = e.parentElement; p && p !== sheet; p = p.parentElement)
          if (Number.parseFloat(getComputedStyle(p).borderLeftWidth) > 0) return true;
        return false;
      };
      const boxed = (e: HTMLElement) =>
        e.matches('.well, .search, footer button') || Number.parseFloat(getComputedStyle(e).borderLeftWidth) > 0;
      const wide = [...sheet.querySelectorAll<HTMLElement>('*')].filter(
        (e) => boxed(e) && !carded(e) && e.getBoundingClientRect().width > sheet.clientWidth * 0.8,
      );
      const first = wide[0]?.getBoundingClientRect();
      for (const e of wide) {
        const b = e.getBoundingClientRect();
        if (first && (Math.abs(b.left - first.left) > PX || Math.abs(b.right - first.right) > PX))
          add('시트 정렬 어긋남', e);
      }
      const focused = sheet.querySelector('button:focus-visible');
      if (focused) add('열자마자 초점 테두리', focused);
    }

    // 6. 겹침: 나란한 조작 칸끼리 포개지지 않는다.
    const controls = all.filter((e) => e.matches('button') && e.getBoundingClientRect().width > 2);
    for (const a of controls)
      for (const z of controls) {
        if (
          a === z ||
          a.parentElement !== z.parentElement ||
          getComputedStyle(z).position === 'absolute' ||
          getComputedStyle(a).position === 'absolute'
        )
          continue;
        const x = a.getBoundingClientRect();
        const y = z.getBoundingClientRect();
        if (
          Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 &&
          Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2
        )
          add('버튼 겹침', a);
      }
    return [...faults];
  });
