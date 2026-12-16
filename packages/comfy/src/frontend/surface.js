// WF-004 · ADR-0033: 확장이 ComfyUI 화면에 띄운 층(대화창)을 태그·글·입력 상태만 담은 나무로 비추고, 입력을 그 요소로 되돌려 보낸다.
// 문자열로 읽어 in-page.js 앞에 붙여 보낸다. 확장마다 다른 DOM을 일반 규칙 하나로 다룬다(어댑터 없음).
// biome-ignore lint/correctness/noUnusedVariables: in-page.js가 이름으로 부른다.
const bittenSurface = (() => {
  const LAYERS = 'dialog[open],[role="dialog"],[role="alertdialog"],.p-dialog,.comfy-modal,.litegraph.dialog';
  const TOASTS = '.p-toast-message';
  const SKIP = new Set([
    'script',
    'style',
    'template',
    'noscript',
    'link',
    'meta',
    'svg',
    'canvas',
    'iframe',
    'video',
    'audio',
  ]);
  const TAGS = new Set([
    'div',
    'section',
    'header',
    'footer',
    'form',
    'fieldset',
    'legend',
    'p',
    'span',
    'label',
    'strong',
    'em',
    'small',
    'code',
    'pre',
    'ul',
    'ol',
    'li',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'hr',
    'br',
    'details',
    'summary',
    'button',
    'a',
    'input',
    'textarea',
    'select',
    'img',
  ]);
  const ATTRS = ['role', 'aria-label', 'title', 'placeholder', 'type', 'name', 'min', 'max', 'step', 'rows', 'alt'];
  const MAX_NODES = 1500;

  const ids = new WeakMap();
  const els = new Map();
  let seq = 0;
  let before = new Set();
  const notices = [];
  const toasted = new WeakSet();

  // 브라우저 확인 창은 숨은 화면을 멈추게 하므로 알림으로 바꾼다(ADR-0033).
  const answer = (reply) => (m) => {
    notices.push(String(m ?? ''));
    return reply;
  };
  window.alert = answer(undefined);
  window.confirm = answer(false);
  window.prompt = answer(null);

  const idOf = (el) => {
    let id = ids.get(el);
    if (id === undefined) {
      id = ++seq;
      ids.set(el, id);
    }
    els.set(id, new WeakRef(el));
    return id;
  };
  const shown = (el) => el.isConnected && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);
  const floating = (el) => {
    const p = getComputedStyle(el).position;
    return p === 'fixed' || p === 'absolute';
  };
  function candidates() {
    const out = new Set(document.querySelectorAll(LAYERS));
    for (const el of document.body.children) if (floating(el)) out.add(el);
    return [...out].filter(shown);
  }
  /** 누르기 전에 이미 떠 있던 층(ComfyUI 자체 패널 등)은 비추지 않는다. */
  function begin() {
    before = new Set(candidates());
    for (const t of document.querySelectorAll(TOASTS)) toasted.add(t);
    notices.length = 0;
    els.clear();
  }

  const CHECKS = new Set(['checkbox', 'radio']);
  const TYPED = new Set(['INPUT', 'TEXTAREA']);
  /** 입력 상태(값·체크·펼침·끔). 속성이 아니라 지금 값이다. */
  const stateOf = (el) => ({
    ...(el.disabled ? { disabled: true } : {}),
    ...(TYPED.has(el.tagName) ? { value: el.value } : {}),
    ...(CHECKS.has(el.type) ? { checked: el.checked } : {}),
    ...(el.tagName === 'DETAILS' ? { open: el.open } : {}),
    ...(el.tagName === 'IMG' && el.src.startsWith('data:') ? { src: el.src } : {}),
  });
  function attrsOf(el) {
    const a = Object.fromEntries(ATTRS.map((k) => [k, el.getAttribute(k)]).filter(([, v]) => v));
    return Object.assign(a, stateOf(el));
  }
  const rowish = (el) => {
    const s = getComputedStyle(el);
    return (s.display.endsWith('flex') && !s.flexDirection.startsWith('column')) || s.display.endsWith('grid');
  };
  const textOf = (c) => {
    const t = c.textContent.replace(/\s+/g, ' ');
    return t.trim() ? t : null;
  };
  /** 자식: 글은 문자열, 요소는 나무. 고르기는 options로, 글 상자는 value로 따로 싣는다. */
  function kidsOf(el, budget) {
    const kids = [];
    for (const c of el.childNodes) {
      const k = c.nodeType === 3 ? textOf(c) : c.nodeType === 1 ? tree(c, budget) : null;
      if (k) kids.push(k);
    }
    return kids;
  }
  const optionsOf = (el) =>
    [...el.options].map((o) => ({ value: o.value, label: o.label || o.text, selected: o.selected }));

  const OPAQUE = new Set(['select', 'textarea']);
  /** 빈 칸은 싣지 않는다. */
  const compact = (node) => Object.fromEntries(Object.entries(node).filter(([, v]) => v !== undefined));

  function tree(el, budget) {
    const tag = el.tagName.toLowerCase();
    if (budget.left-- <= 0 || SKIP.has(tag) || !shown(el)) return null;
    const shape = TAGS.has(tag) ? tag : 'div';
    const kids = OPAQUE.has(tag) ? [] : kidsOf(el, budget);
    return compact({ id: idOf(el), tag: shape, ...partsOf(el, tag, kids), row: rowOf(el, shape, kids) });
  }
  const rowOf = (el, shape, kids) => (shape === 'div' && kids.length > 1 && rowish(el) ? true : undefined);
  function partsOf(el, tag, kids) {
    const attrs = attrsOf(el);
    return {
      attrs: Object.keys(attrs).length ? attrs : undefined,
      options: tag === 'select' ? optionsOf(el) : undefined,
      kids: kids.length ? kids : undefined,
    };
  }

  function drainToasts() {
    for (const t of document.querySelectorAll(TOASTS)) {
      if (toasted.has(t)) continue;
      toasted.add(t);
      const text = t.textContent.replace(/\s+/g, ' ').trim();
      if (text) notices.push(text);
    }
  }

  /** 지금 떠 있는 새 층(겹친 것은 바깥 하나)과 쌓인 알림. */
  function snapshot() {
    drainToasts();
    const fresh = candidates().filter((el) => !before.has(el));
    const tops = fresh.filter((el) => !fresh.some((o) => o !== el && o.contains(el)));
    const budget = { left: MAX_NODES };
    const layers = tops.map((el) => tree(el, budget)).filter(Boolean);
    return { layers, notices: notices.splice(0) };
  }

  const setNative = (el, value) => {
    const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
    if (desc?.set) desc.set.call(el, value);
    else el.value = value;
  };
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
  function close(el) {
    if (el.tagName === 'DIALOG') return el.close();
    for (const target of [el, document])
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    if (shown(el))
      el.querySelector(
        '[aria-label="Close"],[aria-label="닫기"],.p-dialog-close-button,.p-dialog-header-close',
      )?.click();
  }

  /** 비춘 요소에 사용자의 손을 되돌려 보낸다. 요소를 잃었으면 false. */
  function dispatch({ id, type, value }) {
    const el = els.get(id)?.deref();
    if (!el?.isConnected) return false;
    if (type === 'close') close(el);
    else if (type === 'click') el.click();
    else if (el.type === 'checkbox' || el.type === 'radio') {
      if (el.checked !== Boolean(value)) el.click();
    } else {
      el.focus?.();
      setNative(el, String(value ?? ''));
      fire(el, 'input');
      fire(el, 'change');
    }
    return true;
  }

  return { begin, snapshot, dispatch };
})();
