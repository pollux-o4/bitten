// GAL-001 7: 소리 자산의 대표 그림. 같은 seed는 늘 같은 그림(칸·뷰어·피드 표지가 어긋나지 않게).
// <img>로만 쓰인다: 스크립트·외부 참조 없음, 글꼴은 시스템 글꼴.

const EDGE = 512;
const BARS = 23;
/** 브랜드 팔레트(tokens.css의 wine·teal·amber). SVG 이미지는 CSS 변수를 못 읽어 값으로 둔다. */
const HUES = [
  ['#cc4466', '#7a2338'],
  ['#5cc8cf', '#1d6b73'],
  ['#ffb340', '#8a5200'],
] as const;

/** seed 문자열 → 0~1 난수열(mulberry32). */
function rng(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const f = (n: number) => n.toFixed(1);

export function soundArt(seed: string, duration?: number): string {
  const r = rng(seed);
  const [hot, deep] = HUES[Math.floor(r() * HUES.length)] ?? HUES[0];
  const bx = f(150 + r() * 212);
  const by = f(150 + r() * 160);
  // 말소리처럼: 가운데가 부푼 포락선 × 마디 진동 × 떨림.
  const phase = r() * Math.PI * 2;
  const pitch = 2.2 + r() * 2.4;
  const gap = 16;
  const w = 9;
  const x0 = (EDGE - (BARS - 1) * gap) / 2;
  const bars = Array.from({ length: BARS }, (_, i) => {
    const u = i / (BARS - 1);
    const env = Math.sin(Math.PI * u) ** 0.8;
    const syl = 0.55 + 0.45 * Math.abs(Math.sin(pitch * Math.PI * u + phase));
    const h = Math.max(14, 210 * env * syl * (0.7 + 0.3 * r()));
    const x = x0 + i * gap - w / 2;
    return `<rect x="${f(x)}" y="${f(EDGE / 2 - h / 2)}" width="${w}" height="${f(h)}" rx="4.5"/>`;
  }).join('');
  const label = duration
    ? `<g transform="translate(32 404)"><rect width="${clock(duration).length * 24 + 84}" height="76" rx="38" fill="#000" fill-opacity=".42"/>` +
      `<path d="M30 28v20M39 22v32M48 30v16" stroke="#e9e6df" stroke-width="4.5" stroke-linecap="round"/>` +
      `<text x="66" y="51" font-family="system-ui,-apple-system,'Segoe UI',sans-serif" font-size="36" font-weight="650" fill="#e9e6df" style="font-variant-numeric:tabular-nums">${clock(duration)}</text></g>`
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${EDGE} ${EDGE}" width="${EDGE}" height="${EDGE}">` +
    `<defs><radialGradient id="b" cx="${bx}" cy="${by}" r="340" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="${hot}" stop-opacity=".55"/><stop offset=".45" stop-color="${deep}" stop-opacity=".35"/><stop offset="1" stop-color="#151412" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="w" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e9e6df" stop-opacity=".78"/></linearGradient></defs>` +
    `<rect width="${EDGE}" height="${EDGE}" fill="#201e1b"/><rect width="${EDGE}" height="${EDGE}" fill="url(#b)"/>` +
    `<g fill="url(#w)">${bars}</g>${label}</svg>`
  );
}
