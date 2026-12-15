import b1 from './batch1.json' with { type: 'json' };
import b2 from './batch2.json' with { type: 'json' };
import b3 from './batch3.json' with { type: 'json' };
import b4 from './batch4.json' with { type: 'json' };
import b5 from './batch5.json' with { type: 'json' };

/**
 * ComfyUI가 설명을 주지 않는 공식 노드의 한 줄 설명. 이름은 엔진 번역이 정본.
 * 설명은 공문서체 명사형 종결(서술어미 없음, 40자 이내). 형식은 glossary.test.ts가 강제한다.
 * 모르는 노드(커스텀·새 버전)는 undefined.
 */
const ALL: Readonly<Record<string, string>> = Object.freeze({ ...b1, ...b2, ...b3, ...b4, ...b5 });

export const nodeDesc = (type: string): string | undefined => ALL[type];
export const nodeDescs = (): Readonly<Record<string, string>> => ALL;
