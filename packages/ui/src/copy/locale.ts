// UI-011
export const LOCALES = ['ko', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

const KEY = 'bitten-locale';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

const isLocale = (v: unknown): v is Locale => (LOCALES as readonly unknown[]).includes(v);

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

export function saveLocale(l: Locale, s: Storage | undefined = storage()): void {
  s?.setItem(KEY, l);
  current = l;
}
