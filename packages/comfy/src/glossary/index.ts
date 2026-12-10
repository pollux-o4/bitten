import b1 from './batch1.json' with { type: 'json' };
import b2 from './batch2.json' with { type: 'json' };
import b3 from './batch3.json' with { type: 'json' };
import b4 from './batch4.json' with { type: 'json' };
import b5 from './batch5.json' with { type: 'json' };

/**
 * ComfyUI 공식 노드(커스텀·유료 API 제외) 한국어 이름·한 줄 설명. 노드 그래프를 처음 보는 사람에게 보여 줄 말의 정본.
 * 이름은 명사구, 설명은 공문서체 명사형 종결(서술어미 없음, 40자 이내). 형식은 glossary.test.ts가 강제한다.
 * 모르는 노드(커스텀·새 버전)는 undefined: 화면은 원래 이름을 쓴다.
 */
export type NodeTerm = { readonly name: string; readonly desc: string };

const ALL: Readonly<Record<string, NodeTerm>> = Object.freeze({ ...b1, ...b2, ...b3, ...b4, ...b5 });

export const nodeTerm = (type: string): NodeTerm | undefined => ALL[type];
export const nodeTerms = (): Readonly<Record<string, NodeTerm>> => ALL;
