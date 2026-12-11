import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BNotice, BPressButton } from '../index';

const meta: Meta = { title: 'Components/Surface/Notice' };
export default meta;
const bg =
  'position:relative;width:min(360px,100%);height:420px;border-radius:32px;overflow:hidden;background:radial-gradient(circle at 30% 30%,#f4a261,transparent 70%),conic-gradient(from 40deg,#3a86ff,#f4a261,#3a86ff)';
// 화면 위 알림: 뒤 화면을 잠그지 않는다. 좁은 화면은 두 줄, 넓은 화면은 한 줄.
export const Notice: StoryObj = {
  render: () => ({
    components: { BNotice, BPressButton },
    template: `<div style="${bg}"><BNotice title="앱으로 설치" note="주소창 없이 넓은 화면으로 사용" close-label="닫기"><BPressButton variant="primary">설치</BPressButton><template #more><BPressButton variant="plain">1주일간 열지 않기</BPressButton><BPressButton variant="plain">자동으로 열지 않기</BPressButton></template></BNotice></div>`,
  }),
};
