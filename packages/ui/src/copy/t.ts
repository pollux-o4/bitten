import { ko } from './ko';

export type CopyKey = keyof typeof ko;

type ExtractParams<S extends string> = S extends `${string}{${infer Param}}${infer Rest}`
  ? Param | ExtractParams<Rest>
  : never;

type CopyParams<K extends CopyKey> = ExtractParams<(typeof ko)[K]>;

type ParamArgs<K extends CopyKey> = [CopyParams<K>] extends [never]
  ? []
  : [params: Record<CopyParams<K>, string | number>];

/** 자리표시자 {name}을 값으로 바꾼다. 없는 값은 그대로 둔다(빠진 인자는 t의 타입이 막는다). */
export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) =>
    name in params ? String(params[name]) : `{${name}}`,
  );
}

export function t<K extends CopyKey>(key: K, ...args: ParamArgs<K>): string {
  return interpolate(ko[key], args[0]);
}
