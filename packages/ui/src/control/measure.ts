/** 글 높이 재기용 숨은 거울 textarea 하나를 모든 칸이 나눠 쓴다(Flyweight). 실제 칸을 건드리지 않으므로 잴 때 화면·바깥 스크롤이 흔들리지 않는다. */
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
