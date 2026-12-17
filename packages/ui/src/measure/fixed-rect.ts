/**
 * UI-003 떠 있는 층(position:fixed·top layer)의 좌표. 넓은 화면은 html에 양쪽 막대 자리(both-edges)가 있어
 * fixed 기준이 왼쪽 막대 폭만큼 안쪽이다: 화면 좌표(getBoundingClientRect)를 그대로 쓰면 그만큼 오른쪽으로 밀린다.
 * 기준 요소에 붙는 층은 이것으로 잰다. view는 fixed 기준 상자의 크기.
 */
export function fixedRect(el: Element): DOMRect {
  const r = el.getBoundingClientRect();
  const x = document.documentElement.getBoundingClientRect().left;
  return x ? new DOMRect(r.left - x, r.top, r.width, r.height) : r;
}

export const fixedView = () => ({ width: document.documentElement.clientWidth, height: innerHeight });
