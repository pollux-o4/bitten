import { BBentoGrid, t } from '@bitten/ui';
import AccountPanel from '../views/AccountPanel.vue';

// 검수용(App): 방 계정 만들기·로그인(SHARE-005). 거절 문구는 host 오류 코드 → 문구 사전 그대로.
const recovery = 'Q7xk2Lm9Pa4Rt8Vw3Ny6';
export default {
  title: 'App/참여자/계정',
  component: AccountPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-005' },
  decorators: [
    () => ({ components: { BBentoGrid }, template: '<BBentoGrid style="max-width:480px"><story /></BBentoGrid>' }),
  ],
};
/** 만들기 2단계(복구 비밀번호·동의). 1단계 칸은 '닉네임 겹침'이 보인다. */
export const Create = { name: '만들기', args: { mode: 'create', host: '지훈', recovery, startAt: 'keep' } };
export const NameTaken = {
  name: '닉네임 겹침',
  args: { mode: 'create', host: '지훈', recovery, notice: t('error.share.nameTaken') },
};
export const Signin = { name: '로그인', args: { mode: 'signin', host: '지훈', passkey: true } };
export const Wrong = {
  name: '틀림',
  args: { mode: 'signin', host: '지훈', notice: t('error.share.signinFailed') },
};
export const Locked = {
  name: '잠김',
  args: {
    mode: 'signin',
    host: '지훈',
    notice: t('error.share.signinLocked'),
    retryAt: Date.now() + 3 * 60_000,
  },
};
