// 앱 상태의 창구(Facade). 화면은 useBitten()만 쓰고, 관심사별 구현은 store/ 아래에 있다.
import { assets } from './store/assets';
import { refresh, selectHost, start } from './store/connection';
import { engines } from './store/engines';
import { jobs } from './store/jobs';
import { library } from './store/library';
import { active, engineLabel, engineLabels, state } from './store/state';

export type { Outcome } from './store/outcome';

const bitten = {
  state,
  active,
  engineLabels,
  engineLabel,
  start,
  selectHost,
  reconnect: refresh,
  ...jobs,
  ...library,
  ...engines,
  ...assets,
};

export const useBitten = () => bitten;
