import { BBentoGrid } from '@bitten/ui';
import type { Here } from '../lib/install/browser';
import type { InstallStatus } from '../lib/install/status';
import InstallGuide from '../views/InstallGuide.vue';
import InstallPanel from '../views/InstallPanel.vue';

// 참여자(게스트)는 Tailscale HTTPS 주소로만 진입하므로 서버 PC·4단계 마법사 없이 이 기기 설치(single)만 표시한다.
const phone: Here = { role: 'remote', device: 'phone' };
const progress = { done: 2, total: 3 };

const render =
  (status: InstallStatus, withGuide = false) =>
  () => ({
    components: { BBentoGrid, InstallGuide, InstallPanel },
    setup: () => ({ status, here: phone, progress, withGuide }),
    template: `
    <div style="display:grid;gap:16px;max-width:440px;margin:0 auto;padding:16px">
      <InstallGuide v-if="withGuide" :status="status" :role="here.role" />
      <BBentoGrid>
        <InstallPanel single :status="status" :here="here" :progress="progress" :folded="false" />
      </BBentoGrid>
    </div>
  `,
  });

export default {
  title: 'App/참여자/설치',
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-003' },
};

export const Ready = { name: '바로 설치 가능 (배너 + 카드)', render: render('ready', true) };
export const Ios = { name: 'iOS Safari 홈 화면 추가', render: render('ios', true) };
export const Manual = { name: '브라우저 메뉴 수동 설치', render: render('manual', true) };
export const Installed = { name: '설치 완료', render: render('installed') };
export const Update = { name: '새 버전 업데이트', render: render('update') };
