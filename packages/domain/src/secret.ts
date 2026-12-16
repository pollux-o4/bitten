import { optionPath } from './graph.ts';

// SEC-001: 단어 경계 = 영숫자가 아닌 글자 또는 양 끝(`max_tokens`·`tokenizer`는 아님).
const SECRET_WORD = /(?:^|[^a-z0-9])(?:api_?key|token|passw(?:or)?d|secret|access_key|private_key)(?=$|[^a-z0-9])/i;

export const isSecretInput = (input: string): boolean => SECRET_WORD.test(input);

/** 칸 키(`3.api_key#/a`)의 입력 이름으로 판정. */
export const isSecretKey = (key: string): boolean => isSecretInput(optionPath(key)[1]);

export type SecretState = 'set' | 'empty';
export const secretState = (value: unknown): SecretState =>
  value === undefined || value === null || value === '' ? 'empty' : 'set';
