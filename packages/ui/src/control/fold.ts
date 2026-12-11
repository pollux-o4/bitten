/** 접기 칸의 높이: DOM 측정(contentHeight)과 순수 규칙(foldHeight). 글 높이 재기용 숨은 거울 textarea 하나를 모든 칸이 나눠 쓴다(Flyweight). 실제 칸을 건드리지 않으므로 잴 때 화면·바깥 스크롤이 흔들리지 않는다. */
const COPIED = [
  'boxSizing',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderStyle',
  'font',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'textIndent',
  'textTransform',
  'whiteSpace',
  'wordBreak',
  'overflowWrap',
  'tabSize',
  'scrollbarGutter',
  'scrollbarWidth',
] as const;
let mirror: HTMLTextAreaElement | null = null;

/** el과 같은 폭·글꼴로 글 전체를 담을 때의 테두리 포함 높이(px). */
export function contentHeight(el: HTMLTextAreaElement): number {
  if (!mirror) {
    mirror = document.createElement('textarea');
    mirror.setAttribute('aria-hidden', 'true');
    mirror.tabIndex = -1;
    Object.assign(mirror.style, {
      position: 'absolute',
      top: '0',
      left: '-9999px',
      height: '0',
      overflow: 'hidden',
      visibility: 'hidden',
      pointerEvents: 'none',
    });
    document.body.append(mirror);
  }
  const cs = getComputedStyle(el);
  for (const k of COPIED) mirror.style[k] = cs[k];
  mirror.style.width = `${el.getBoundingClientRect().width}px`;
  mirror.value = el.value || el.placeholder;
  return mirror.scrollHeight + Number.parseFloat(cs.borderTopWidth) + Number.parseFloat(cs.borderBottomWidth);
}

/** 접기 규칙(순수 함수, O(1)): 최소 rows줄 ≤ 높이 ≤ 접힘 shut줄 / 펼침 화면 60%(shut줄보다 작지 않게). over = 글이 접힘 높이를 넘음. */
export function foldHeight(m: {
  full: number;
  line: number;
  pad: number;
  rows: number;
  shut: number;
  viewport: number;
  open: boolean;
}) {
  const shut = m.line * m.shut + m.pad;
  const cap = m.open ? Math.max(m.viewport * 0.6, shut) : shut;
  return { height: Math.max(m.line * m.rows + m.pad, Math.min(m.full, cap)), over: m.full > shut + 1 };
}
