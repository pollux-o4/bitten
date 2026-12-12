// UI-011: 화면 언어. 처음엔 브라우저 언어, 설정에서 고르면 기기에 기억(localStorage `bitten-locale`).
// 바꾸면 화면을 다시 연다(문구는 그릴 때 한 번 읽는다).
export const LOCALES = ['ko', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

const KEY = 'bitten-locale';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

const isLocale = (v: unknown): v is Locale => (LOCALES as readonly unknown[]).includes(v);

/** 저장한 값이 우선, 없으면 브라우저 언어(한국어면 ko, 그 밖은 en), 둘 다 없으면 ko. */
export function detectLocale(stored: string | null | undefined, browser: string | undefined): Locale {
  if (isLocale(stored)) return stored;
  if (!browser) return 'ko';
  return browser.toLowerCase().startsWith('ko') ? 'ko' : 'en';
}

const storage = (): Storage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};

// 브라우저 밖(Node 테스트)은 운영체제 언어를 따르지 않고 ko로 고정한다.
let current: Locale = detectLocale(
  storage()?.getItem(KEY),
  globalThis.document ? globalThis.navigator?.language : undefined,
);

export const locale = (): Locale => current;

/** 고른 언어를 기기에 남긴다. 화면 갱신(다시 열기)은 부르는 쪽 몫. */
export function saveLocale(l: Locale, s: Storage | undefined = storage()): void {
  s?.setItem(KEY, l);
  current = l;
}
