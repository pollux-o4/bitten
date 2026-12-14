import { en } from './en';
import { attachJosa } from './josa';
import type { CopyKey, CopyParams } from './keys';
import { ko } from './ko';
import { type Locale, locale } from './locale';

export type { CopyKey } from './keys';

const DICTS: Record<Locale, Readonly<Record<CopyKey, string>>> = { ko, en };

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
  return interpolate(DICTS[locale()][key], args[0]);
}

/** 키가 실행 중에 정해질 때(오류 코드·동작 표)의 조회. 인자 검사는 부르는 쪽 표가 맡고, 언어는 t와 같이 따른다. */
export const tKey = (key: CopyKey, params?: Record<string, string | number>): string =>
  interpolate(DICTS[locale()][key], params);
