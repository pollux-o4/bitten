// 가짜 host·스토리 전용 메시지 열쇠(시험값, 운영 데이터 아님). 스토리 브라우저는 '나'(a-민지) 열쇠로 연다.
// 실제 앱의 열쇠는 기기에서 만들고 개인키를 내보내지 않는다(dm-device). 여기 개인키는 시나리오를 재현하려고 고정한다.
import type { SealKeyDto } from '@bitten/contracts';

type Jwk = SealKeyDto & { d: string };
export const DM_FIXTURE: Record<'a-민지' | 'a-지수' | 'host', Jwk> = {
  'a-민지': {
    kty: 'EC',
    crv: 'P-256',
    x: 'YwhedM4Qq9zA9YnD0l9KfmCZXBG503Cao66tdjLV_b8',
    y: '0k3JLvqgqMKIZJavwNqjVofv5Pud85A4heW0_LlIspM',
    d: 'K8RHXZfSpeFeuhutsO545EkMQV3K4VxY9S62i-pirsA',
  },
  'a-지수': {
    kty: 'EC',
    crv: 'P-256',
    x: 'GM294MQJRJSD9JX_XqVntBZC6A7huAG73ixpRz1MLZc',
    y: 'U4DCQg9-Gbrvm7jXatHywaH2onI7lpixHHQos1inLTk',
    d: 'MqplEgmkjiIDla0bwosxFAj1Lkw1-uCu7taMc6i82EE',
  },
  host: {
    kty: 'EC',
    crv: 'P-256',
    x: 'qb55MupjGsAPwml0cZxAx6aQQmT7I2xpBei9YfPhFpQ',
    y: '0av6exJ5qt_MY_1PXoaR3JeTXlvZ9LwCux2Gd49giqc',
    d: 'W8vrqWvk-t5xkUPu50EMU4v7So3T9sT5XWg9QyDB4Jc',
  },
};
export const dmPublic = ({ kty, crv, x, y }: Jwk): SealKeyDto => ({ kty, crv, x, y });
export const dmPrivate = (k: Jwk) =>
  crypto.subtle.importKey('jwk', { ...k, ext: true }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
