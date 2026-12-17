import type { Page } from '@playwright/test';

// UI-007 접고 펴는 전환·등장 모션 도중의 중간 모습은 깨짐이 아니다: 끝이 있는 애니메이션이 끝난 뒤 잰다.
export const finishMotion = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    const finite = () =>
      document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY);
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    // 도는 모션은 끝까지 기다린다(폭이 바뀌어 새로 시작한 전환·배치 포함, 잠잠해질 때까지 몇 차례).
    // 멈춰 둔(paused) 것은 finished가 오지 않으니 차례마다 1.5초 상한 뒤 끝 상태로 건너뛴다.
    for (let round = 0; round < 4; round++) {
      await frames();
      const live = finite();
      if (!live.length) break;
      await Promise.race([
        Promise.all(live.map((a) => a.finished.catch(() => undefined))),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
      for (const a of finite())
        try {
          a.finish();
        } catch {}
    }
    await frames();
  });

export const layoutFaults = async (page: Page) => {
  await finishMotion(page);
  return page.evaluate(async () => {
    const PX = 1;
    const TIGHT = 4;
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

    // page.evaluate가 함수 본문만 브라우저로 보내므로 검사를 안에 둔다.
    const parents = function* (e: HTMLElement) {
      for (let p: HTMLElement | null = e; p && p !== document.body; p = p.parentElement) yield p;
    };

    const checkScroll = (e: HTMLElement, c: CSSStyleDeclaration) => {
      if (/auto|scroll/.test(c.overflowY) && c.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + PX)
        add('가로 스크롤', e);
    };

    const checkControl = (e: HTMLElement) => {
      if (!e.matches('button, input, textarea, select, [role=checkbox], [role=switch], [role=radio]')) return;
      const b = e.getBoundingClientRect();
      if (b.width > 2 && b.height > 2 && (b.left < -PX || b.right > width + PX)) add('화면 밖 조작 칸', e);
    };

    const outside = (x: { left: number; right: number }, b: DOMRect, tol: number) =>
      x.left < b.left - tol || x.right > b.right + tol;
    const clipper = (e: HTMLElement) => {
      for (const p of parents(e)) {
        const s = getComputedStyle(p);
        if (s.position === 'fixed') return undefined; // fixed 요소는 부모에 잘리지 않음
        if (p !== e && /hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis') return p;
      }
      return undefined;
    };
    const checkBoxClip = (e: HTMLElement, c: CSSStyleDeclaration) => {
      const own = e.getBoundingClientRect();
      if (!e.textContent?.trim() || own.width <= 2 || c.display === 'inline') return;
      const b = clipper(e)?.getBoundingClientRect();
      if (b && b.width > 2 && outside(own, b, 2)) add('칸 잘림', e);
    };

    const textBox = (e: HTMLElement) => {
      const nodes = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      if (!nodes.length) return undefined;
      const range = document.createRange();
      range.setStart(nodes[0] as Node, 0);
      range.setEndAfter(nodes[nodes.length - 1] as Node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      if (!rects.length) return undefined;
      return {
        left: Math.min(...rects.map((r) => r.left)),
        right: Math.max(...rects.map((r) => r.right)),
        lines: new Set(rects.map((r) => Math.round(r.top))).size,
      };
    };
    type TextBox = NonNullable<ReturnType<typeof textBox>>;

    const checkSplit = (e: HTMLElement, c: CSSStyleDeclaration, { left, right, lines }: TextBox) => {
      const button = e.closest('button');
      if (button && lines > 1 && button.textContent?.trim() === e.textContent?.trim()) add('버튼 글자 줄바꿈', e);
      if (lines > 2 && (e.textContent?.trim().length ?? 0) > 3 && right - left < Number.parseFloat(c.fontSize) * 2.2)
        add('글자가 세로로 쪼개짐', e);
    };

    const textStep = (p: HTMLElement, left: number, right: number, ellipsis: boolean) => {
      const s = getComputedStyle(p);
      const b = p.getBoundingClientRect();
      const clamped = s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none';
      // 말줄임·스크린리더 전용(아주 작은 칸)은 잘림 아님.
      const r = clamped ? Math.min(right, b.right) : right;
      const el = ellipsis || clamped || b.width <= 2 || b.height <= 2;
      const cut = !el && /hidden|clip|auto|scroll/.test(s.overflowX) && outside({ left, right: r }, b, PX);
      return { right: r, ellipsis: el, cut, fixed: s.position === 'fixed' };
    };
    const offScreen = (left: number, right: number) => left < -PX || right > width + PX;
    const checkTextClip = (e: HTMLElement, left: number, right: number) => {
      let st = { right, ellipsis: false, cut: false, fixed: false };
      for (const p of parents(e)) {
        st = textStep(p, left, st.right, st.ellipsis);
        if (st.cut || st.fixed) break;
      }
      if (st.cut) add('글자 잘림', e);
      if (!st.ellipsis && offScreen(left, st.right)) add('화면 밖 글자', e);
      return st.right;
    };

    const checkPadding = (e: HTMLElement, left: number, right: number) => {
      for (const p of parents(e)) {
        const s = getComputedStyle(p);
        const painted = s.backgroundColor !== 'rgba(0, 0, 0, 0)' || Number.parseFloat(s.borderLeftWidth) > 0;
        if (!painted || Number.parseFloat(s.borderTopLeftRadius) < 4) continue;
        const b = p.getBoundingClientRect();
        if (b.width > 2 && (left - b.left < TIGHT - 0.5 || b.right - right < TIGHT - 0.5) && left >= b.left - PX)
          add('여백 부족', e);
        return;
      }
    };

    for (const e of all) {
      const c = getComputedStyle(e);
      checkScroll(e, c);
      checkControl(e);
      checkBoxClip(e, c);
      const box = textBox(e);
      if (!box) continue;
      checkSplit(e, c, box);
      const right = checkTextClip(e, box.left, box.right);
      checkPadding(e, box.left, right);
    }

    const checkSheet = (sheet: HTMLElement) => {
      // 카드 안쪽 칸은 카드 여백을 따름.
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
    };
    for (const sheet of document.querySelectorAll<HTMLElement>('[role=dialog]')) checkSheet(sheet);

    const sideBySide = (a: HTMLElement, z: HTMLElement) =>
      a !== z &&
      a.parentElement === z.parentElement &&
      getComputedStyle(z).position !== 'absolute' &&
      getComputedStyle(a).position !== 'absolute';
    const overlaps = (x: DOMRect, y: DOMRect) =>
      Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 &&
      Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2;
    const controls = all.filter((e) => e.matches('button') && e.getBoundingClientRect().width > 2);
    const overlapping = (a: HTMLElement) =>
      controls.some((z) => sideBySide(a, z) && overlaps(a.getBoundingClientRect(), z.getBoundingClientRect()));
    for (const a of controls.filter(overlapping)) add('버튼 겹침', a);
    return [...faults];
  });
};
