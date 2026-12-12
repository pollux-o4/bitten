import { en } from './en';
import type { CopyKey, CopyParams } from './keys';
import { ko } from './ko';
import { type Locale, locale } from './locale';

export type { CopyKey } from './keys';

const DICTS: Record<Locale, Readonly<Record<CopyKey, string>>> = { ko, en };

type ParamArgs<K extends CopyKey> = [CopyParams<K>] extends [never]
  ? []
  : [params: Record<CopyParams<K>, string | number>];

/** 자리표시자 {name}을 값으로 바꾼다. 없는 값은 그대로 둔다(빠진 인자는 t의 타입이 막는다). */
export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => (name in params ? String(params[name]) : `{${name}}`));
}

export function t<K extends CopyKey>(key: K, ...args: ParamArgs<K>): string {
  return interpolate(DICTS[locale()][key], args[0]);
}
