// e2e 화면 조작 SSoT: 스텝(apps/web/e2e/steps/)이 있는 조작을 spec이 직접 쓰면 센다.
// 화면이 바뀌면 스텝 한 곳만 고치도록, 기존 직접 사용은 래칫으로 줄인다.
import type { Rule } from '../rule.ts';
import { e2eSpecs, read } from '../source.ts';

/** 스텝이 맡은 조작의 직접 로케이터. 새 스텝을 만들면 여기에 그 조작을 더한다. */
export const STEP_OWNED: readonly RegExp[] = [
  /getByLabel\('워크플로 파일 고르기'\)\s*\.setInputFiles/g, // importGraph · openCustomFromGraph
  /getByRole\('button', \{ name: \/\^[^/]+, (고정|나|친구|\()/g, // slot · setSlotMode
];

export const inlineStepOps = (text: string): number =>
  STEP_OWNED.reduce((n, re) => n + (text.match(re)?.length ?? 0), 0);

export const e2eSteps: Rule = {
  name: 'e2e-steps',
  spec: 'TEST-001',
  measure: () => {
    const notes: string[] = [];
    let total = 0;
    for (const f of e2eSpecs()) {
      const n = inlineStepOps(read(f));
      if (n) notes.push(`${f}: ${n} (steps/ 함수로 바꿀 것)`);
      total += n;
    }
    return { counts: { inlineStepOps: total }, notes };
  },
};
