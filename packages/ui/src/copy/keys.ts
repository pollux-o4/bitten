// UI-011: 문구 키·자리표시자 타입. 사전(en)과 t가 함께 쓰며, 순환을 막으려 값은 import하지 않는다.
import type { ko } from './ko';

export type CopyKey = keyof typeof ko;

type ExtractParams<S extends string> = S extends `${string}{${infer Param}}${infer Rest}`
  ? Param | ExtractParams<Rest>
  : never;

export type CopyParams<K extends CopyKey> = ExtractParams<(typeof ko)[K]>;

/** UI-011: 다른 언어 사전은 ko와 키가 같고, 문구마다 자리표시자 이름이 같아야 한다(어긋나면 tsc 실패). */
export type SameCopy<D extends Record<CopyKey, string> & Record<Exclude<keyof D, CopyKey>, never>> = {
  [K in CopyKey]: [ExtractParams<D[K]>] extends [CopyParams<K>]
    ? [CopyParams<K>] extends [ExtractParams<D[K]>]
      ? D[K]
      : `placeholder mismatch: ${K}`
    : `placeholder mismatch: ${K}`;
};
