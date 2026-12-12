// 화면 목록 정본 하나(SSoT): 앱 라우팅·탭·Storybook 시나리오·스토리 계약 검사가 모두 여기서 읽는다.
export const VIEWS = ['home', 'gallery', 'workflow', 'settings', 'models', 'vault', 'install', 'help'] as const;
export type View = (typeof VIEWS)[number];

/** 주소 하나 = 화면 + 그 안의 항목(예: #workflow/<id>). 항목이 있으면 새로 고침·뒤로 가기·폰으로 보내기가 그 자리로 온다. */
export interface Route {
  view: View;
  item: string;
}

const isView = (v: string): v is View => (VIEWS as readonly string[]).includes(v);

/** '#workflow/local%3Aa.json' → { view: 'workflow', item: 'local:a.json' }. 모르는 화면은 홈. O(1). */
export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const cut = raw.indexOf('/');
  const head = cut < 0 ? raw : raw.slice(0, cut);
  if (!isView(head)) return { view: 'home', item: '' };
  let item = '';
  if (cut >= 0) {
    try {
      item = decodeURIComponent(raw.slice(cut + 1));
    } catch {
      item = '';
    }
  }
  return { view: head, item };
}

/** parseRoute의 역. 항목 id는 인코딩해 '/'·':'가 들어 있어도 한 조각으로 남는다. */
export const routeHash = (view: View, item = '') => (item ? `${view}/${encodeURIComponent(item)}` : view);
