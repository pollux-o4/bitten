import { API, type EngineInstallPlanDto, type EngineInstallStatusDto } from '@bitten/contracts';
import { request } from './http';

export const engineInstallApi = {
  plan: () => request<EngineInstallPlanDto>(API.engineInstallPlan),
  start: (dir: string, consent = true) => request<EngineInstallStatusDto>(API.engineInstalls, 'POST', { consent, dir }),
  status: () => request<EngineInstallStatusDto>(API.engineInstalls),
};
