// UI-010 · 앱 아이콘: 마크 기하 하나 + 브랜드 색에서 모든 플랫폼 아이콘·manifest를 파생한다.
// 실행: pnpm --filter @bitten/web icons (마크·색·표를 바꾼 뒤). 검사: ui-010.feature.test.ts가 파생 결과와 저장본이 같은지 본다.
import { readFileSync, writeFileSync } from 'node:fs';
import { brand } from '@bitten/ui/tokens';

/** 마크 기하(64 격자): 원 → 원으로 한 입 깎음 → 떨어져 나온 둥근 사각 조각 하나. */
const VIEW = 64;
const BODY = { cx: 29, cy: 35, r: 27 };
const BITE = { cx: 50, cy: 15, r: 15 };
const CRUMB = { x: 47, y: 5, size: 10, rx: 2.5 };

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

/** 그리는 방식: mark=투명 바탕 마크 · plate=브랜드 판 + 흰 마크(scale=판 대비 마크) · mono=흰 실루엣(알파만 쓰임). */
interface IconTarget {
  readonly file: string;
  readonly size: number;
  readonly kind: 'mark' | 'plate' | 'mono';
  readonly scale?: number;
  readonly purpose?: 'maskable' | 'monochrome';
  readonly install: boolean;
}

/** 아이콘 표(정본): 생성기와 manifest가 이 표 하나를 읽는다. install=manifest에 싣는지. */
export const ICONS: readonly IconTarget[] = [
  { file: 'icon-192.png', size: 192, kind: 'mark', install: true },
  { file: 'icon-512.png', size: 512, kind: 'mark', install: true },
  { file: 'icon-maskable-512.png', size: 512, kind: 'plate', scale: 0.56, purpose: 'maskable', install: true },
  { file: 'icon-monochrome-512.png', size: 512, kind: 'mono', purpose: 'monochrome', install: true },
  { file: 'apple-touch-icon.png', size: 180, kind: 'plate', scale: 0.62, install: false }, // iOS는 투명 불가 → 판
  { file: 'favicon-32.png', size: 32, kind: 'mark', install: false }, // SVG 못 읽는 브라우저
];

/** 마크 중심에서 가장 먼 점까지 거리 / 마크 크기. 원은 중심거리+반지름, 조각은 네 모서리. O(1). */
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
  const mf = new URL('manifest.webmanifest', out);
  const manifest = {
    ...JSON.parse(readFileSync(mf, 'utf8')),
    theme_color: brand.chrome,
    background_color: brand.splash,
    icons: iconManifest(),
  };
  writeFileSync(mf, `${JSON.stringify(manifest, null, 2)}\n`);
}

if (import.meta.main) await render(new URL('../public/', import.meta.url));
