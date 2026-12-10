/** 도움말을 띄울 값어치가 있는지: 보이는 글과 다르거나(아이콘 버튼·전체 경로), 같은 글이 잘렸을 때만. */
export function needsTip(el: Pick<HTMLElement, 'dataset' | 'textContent' | 'scrollWidth' | 'clientWidth'>): boolean {
  const tip = el.dataset.tip?.trim();
  return !!tip && (el.textContent?.trim() !== tip || el.scrollWidth > el.clientWidth);
}
