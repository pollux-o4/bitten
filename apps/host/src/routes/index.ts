// 라우트 등록부: 관심사별 모듈을 모은다. 새 관심사는 모듈 하나를 더하고 여기에 한 줄을 잇는다(OCP).

import type { Route } from '../http/route.ts';
import { assetsRoutes } from './assets.ts';
import { assistRoutes } from './assist.ts';
import { backupRoutes } from './backup.ts';
import { engineInstallRoutes } from './engine-install.ts';
import { enginesRoutes } from './engines.ts';
import { jobsRoutes } from './jobs.ts';
import { linkRoutes } from './link.ts';
import { memberWorkersRoutes } from './member-workers.ts';
import { modelsRoutes } from './models.ts';
import { officialRoutes } from './official.ts';
import { planRoutes } from './plan.ts';
import { pushRoutes } from './push.ts';
import { shareRoutes } from './share.ts';
import { sharedGalleryRoutes } from './shared-gallery.ts';
import { systemRoutes } from './system.ts';
import { usageRoutes } from './usage.ts';
import { vaultRoutes } from './vault.ts';
import { workflowsRoutes } from './workflows.ts';

export const routes: readonly Route[] = [
  ...enginesRoutes,
  ...engineInstallRoutes,
  ...officialRoutes,
  ...modelsRoutes,
  ...systemRoutes,
  ...usageRoutes,
  ...jobsRoutes,
  ...workflowsRoutes,
  ...assetsRoutes,
  ...assistRoutes,
  ...vaultRoutes,
  ...backupRoutes,
  ...planRoutes,
  ...pushRoutes,
  ...shareRoutes,
  ...linkRoutes,
  ...memberWorkersRoutes,
  ...sharedGalleryRoutes,
];
