// GAL-001: 빈 칸 자리 색 = 그 사진의 평균색. 한 번 본 사진은 다음부터 그림이 오기 전에도 그 색으로 기다린다.
const KEY = 'bitten.tile-tone';
const MAX = 3000;
let memo: Map<string, string> | undefined;

function store(): Map<string, string> {
  if (memo) return memo;
  memo = new Map();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) for (const [k, v] of JSON.parse(raw) as [string, string][]) memo.set(k, v);
  } catch {
    // 저장소를 못 쓰면 이번 실행 동안만 기억
  }
  return memo;
}
let saving = 0;
function save() {
  if (saving) return;
  saving = window.setTimeout(() => {
    saving = 0;
    try {
      localStorage.setItem(KEY, JSON.stringify([...store()].slice(-MAX)));
    } catch {
      // 가득 차면 다음 기회에
    }
  }, 1000);
}

/** 같은 그림 주소의 평균색(없으면 undefined) */
export const toneOf = (src: string | undefined) => (src ? store().get(src) : undefined);

/** 그림을 1×1로 줄여 평균색을 배운다(O(1)). 다른 출처 그림 등으로 읽을 수 없으면 건너뛴다. */
export function learnTone(src: string, img: HTMLImageElement) {
  const m = store();
  if (m.has(src) || !img.naturalWidth) return;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    g.drawImage(img, 0, 0, 1, 1);
    const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
    m.delete(src);
    m.set(src, `rgb(${r} ${gg} ${b})`);
    if (m.size > MAX) m.delete(m.keys().next().value as string);
    save();
  } catch {
    // 읽기 금지된 그림
  }
}
