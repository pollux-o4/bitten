import { fitOf } from '@bitten/contracts';
import { ref } from 'vue';
import TemplateFit from '../views/TemplateFit.vue';

export default {
  title: 'App/방장/워크플로/구동 판정',
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'WF-002' },
};
/** WF-002 구동 적절성: 여유·빠듯·부족 가능·확인 중·모름을 한 화면에. 넘는 만큼은 점선. */
export const Fit = {
  name: '여유·빠듯·부족 가능·확인 중·모름',
  render: () => ({
    components: { TemplateFit },
    setup() {
      // 판정은 실제 규칙(fitOf)으로 만든다 — 스토리와 앱이 다른 결과를 보이지 않게.
      const hw = { vram: 15.9, ram: 30.3 };
      const of = (...gib: number[]) =>
        fitOf(
          gib.map((g) => g * 2 ** 30),
          hw,
        );
      const cases = [{ fit: of(6.2, 7.9) }, { fit: of(19.5, 4.5) }, { fit: of(19.5, 9, 6.8) }, { checking: true }, {}];
      const round = ref(0);
      return { cases, round };
    },
    template:
      '<div style="display:grid;gap:12px;max-width:480px"><button type="button" style="justify-self:start" @click="round++">다시 재생</button><TemplateFit v-for="(c,i) in cases" :key="`${round}-${i}`" :fit="c.fit" :checking="!!c.checking" /></div>',
  }),
};
