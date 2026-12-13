// 웹 앱 정보(manifest)의 정본. host가 요청한 사람에 맞춘 홈 화면 이름(SHARE-001 12)을 넣어 내려준다.
// 색·아이콘은 UI-010 생성기(브랜드 토큰·아이콘 표)와 같아야 한다(ui_010이 대조).

const BASE = {
  id: '/',
  lang: 'ko',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  theme_color: '#7a2338',
  background_color: '#201e1b',
  icons: [
    { src: '/icons/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: '/icons/icon-monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
  ],
} as const;

/** 홈 화면 이름을 넣은 manifest. iOS도 manifest 이름을 따르도록 화면에 별도 제목 메타를 두지 않는다. */
export const appManifest = (homeName: string) => ({ ...BASE, name: homeName, short_name: homeName });
