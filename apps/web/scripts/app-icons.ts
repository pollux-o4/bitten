// UI-010
import { writeFileSync } from 'node:fs';
import { brand, markShape } from '@bitten/ui/tokens';

const { view: VIEW, body: BODY, bite: BITE, crumb: CRUMB } = markShape;

export function markSvg(fill: string = brand.mark): string {
  const c = CRUMB;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}">
  <!-- 생성 파일(scripts/app-icons.ts): 직접 고치지 않는다. -->
  <title>bitten</title>
  <mask id="bite"><rect width="${VIEW}" height="${VIEW}" fill="#fff"/><circle cx="${BITE.cx}" cy="${BITE.cy}" r="${BITE.r}"/></mask>
  <circle cx="${BODY.cx}" cy="${BODY.cy}" r="${BODY.r}" fill="${fill}" mask="url(#bite)"/>
  <rect x="${c.x}" y="${c.y}" width="${c.size}" height="${c.size}" rx="${c.rx}" fill="${fill}"/>
</svg>
`;
}

interface IconTarget {
  readonly file: string;
  readonly size: number;
  readonly kind: 'mark' | 'plate' | 'mono';
  readonly scale?: number;
  readonly purpose?: 'maskable' | 'monochrome';
  readonly install: boolean;
}

export const ICONS: readonly IconTarget[] = [
  { file: 'icon-192.png', size: 192, kind: 'mark', install: true },
  { file: 'icon-512.png', size: 512, kind: 'mark', install: true },
  { file: 'icon-maskable-512.png', size: 512, kind: 'plate', scale: 0.56, purpose: 'maskable', install: true },
  { file: 'icon-monochrome-512.png', size: 512, kind: 'mono', purpose: 'monochrome', install: true },
  { file: 'apple-touch-icon.png', size: 180, kind: 'plate', scale: 0.62, install: false }, // iOS는 투명 불가 → 판
  { file: 'favicon-32.png', size: 32, kind: 'mark', install: false }, // SVG 못 읽는 브라우저
];

function markReach(): number {
  const m = VIEW / 2;
  const d = (x: number, y: number) => Math.hypot(x - m, y - m);
  const { x, y, size } = CRUMB;
  return Math.max(d(BODY.cx, BODY.cy) + BODY.r, d(x, y), d(x + size, y), d(x, y + size), d(x + size, y + size)) / VIEW;
}
/** 안드로이드 maskable 안전 영역: 판 가운데 지름 80% 원. */
export const fitsSafeZone = (scale: number) => markReach() * scale <= 0.4;

export function iconManifest() {
  return [
    { src: '/icons/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
    ...ICONS.filter((i) => i.install).map((i) => ({
      src: `/icons/${i.file}`,
      sizes: `${i.size}x${i.size}`,
      type: 'image/png',
      ...(i.purpose ? { purpose: i.purpose } : {}),
    })),
  ];
}

async function render(out: URL) {
  const { default: sharp } = await import('sharp');
  const png = (svg: string, n: number) => sharp(Buffer.from(svg), { density: 1600 }).resize(n, n).png();
  const white = markSvg('#ffffff');
  for (const i of ICONS) {
    const file = new URL(`icons/${i.file}`, out).pathname;
    if (i.kind === 'mark') await png(markSvg(), i.size).toFile(file);
    else if (i.kind === 'mono') await png(white, i.size).toFile(file);
    else {
      const mark = await png(white, Math.round(i.size * (i.scale ?? 1))).toBuffer();
      const plate = { width: i.size, height: i.size, channels: 4 as const, background: brand.mark };
      await sharp({ create: plate })
        .composite([{ input: mark, gravity: 'center' }])
        .png()
        .toFile(file);
    }
  }
  writeFileSync(new URL('icons/favicon.svg', out), markSvg());
}

if (import.meta.main) await render(new URL('../public/', import.meta.url));
