// 여러 계약이 함께 쓰는 값 규칙.
import * as v from 'valibot';

export const Id = v.pipe(v.string(), v.regex(/^[\w-]{1,64}$/));
export const Name = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80));
