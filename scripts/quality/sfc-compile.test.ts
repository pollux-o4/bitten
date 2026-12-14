import { globSync, readFileSync } from 'node:fs';
import { compileTemplate, parse } from 'vue/compiler-sfc';
import { expect, it } from 'vitest';

/** 타입 검사(vue-tsc)가 놓치는 템플릿 컴파일 오류(예: 한 요소에 v-bind 객체 둘)를 화면이 깨지기 전에 잡는다. */
it('모든 .vue 템플릿이 컴파일된다', () => {
  const broken: string[] = [];
  for (const file of globSync('{apps,packages}/*/src/**/*.vue')) {
    const { descriptor, errors } = parse(readFileSync(file, 'utf8'), { filename: file });
    const tpl = descriptor.template;
    const errs = [...errors, ...(tpl ? compileTemplate({ source: tpl.content, filename: file, id: file }).errors : [])];
    if (errs.length) broken.push(`${file}: ${errs.map((e) => (typeof e === 'string' ? e : e.message)).join('; ')}`);
  }
  expect(broken).toEqual([]);
});
