import { attachJosa } from './josa';
import type { CopyKey, CopyParams } from './keys';
import { type Locale, locale } from './locale';

export type { CopyKey } from './keys';

type Dict = Readonly<Record<CopyKey, string>>;
const dicts: Partial<Record<Locale, Dict>> = {};
const LOADERS: Record<Locale, () => Promise<Dict>> = {
  ko: () => import('./ko').then((m) => m.ko),
  en: () => import('./en').then((m) => m.en),
};

export async function loadLocale(l: Locale = locale()): Promise<void> {
  if (!dicts[l]) dicts[l] = await LOADERS[l]();
}

await loadLocale(locale());

const currentDict = (): Dict => (dicts[locale()] ?? dicts.ko ?? dicts.en) as Dict;

type ParamArgs<K extends CopyKey> = [CopyParams<K>] extends [never]
  ? []
  : [params: Record<CopyParams<K>, string | number>];

/** 자리표시자 {name}을 값으로 바꾸고, 바로 뒤 조사 표시(`(으)로` 등)는 값의 받침에 맞춘다. 없는 값은 그대로 둔다. */
export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  const parts = template.split(/\{(\w+)\}/);
  let out = parts[0] ?? '';
  for (let i = 1; i < parts.length; i += 2) {
    const name = parts[i] as string;
    const rest = parts[i + 1] ?? '';
    if (!(name in params)) {
      out += `{${name}}${rest}`;
      continue;
    }
    const value = String(params[name]);
    out += value + attachJosa(value, rest);
  }
  return out;
}

export function t<K extends CopyKey>(key: K, ...args: ParamArgs<K>): string {
  return interpolate(currentDict()[key], args[0]);
}

/** 키가 실행 중에 정해질 때(오류 코드·동작 표)의 조회. 인자 검사는 부르는 쪽 표가 맡고, 언어는 t와 같이 따른다. */
export const tKey = (key: CopyKey, params?: Record<string, string | number>): string =>
  interpolate(currentDict()[key], params);
