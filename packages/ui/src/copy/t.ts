import { en } from './en';
import { ko } from './ko';
import { type Locale, locale } from './locale';

export type CopyKey = keyof typeof ko;

type ExtractParams<S extends string> = S extends `${string}{${infer Param}}${infer Rest}`
  ? Param | ExtractParams<Rest>
  : never;

type CopyParams<K extends CopyKey> = ExtractParams<(typeof ko)[K]>;

/** UI-011: 다른 언어 사전은 ko와 키가 같고, 문구마다 자리표시자 이름이 같아야 한다(어긋나면 tsc 실패). */
export type SameCopy<D extends Record<CopyKey, string> & Record<Exclude<keyof D, CopyKey>, never>> = {
  [K in CopyKey]: [ExtractParams<D[K]>] extends [CopyParams<K>]
    ? [CopyParams<K>] extends [ExtractParams<D[K]>]
      ? D[K]
      : `placeholder mismatch: ${K}`
    : `placeholder mismatch: ${K}`;
};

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
