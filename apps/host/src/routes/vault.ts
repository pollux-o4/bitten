// 비밀 폴더 라우트.

import { VaultCheckRecoveryDto, VaultResetPinDto, VaultSetupDto, VaultUnlockDto } from '@bitten/contracts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';

export const vaultRoutes: Route[] = [
  route('GET', '/api/vault', ({ vault, req }) => ({ json: vault.status(req) })),

  route('POST', '/api/vault/setup', async ({ vault, req }) => {
    const dto = parseDto(VaultSetupDto, await readJson(req));
    vault.setup(dto.pin, dto.recovery);
    return { status: 204 };
  }),

  route('POST', '/api/vault/unlock', async ({ vault, req }) => {
    const dto = parseDto(VaultUnlockDto, await readJson(req));
    const { cookie } = vault.unlock(dto.pin);
    return { status: 204, headers: { 'set-cookie': cookie } };
  }),

  route('POST', '/api/vault/lock', ({ vault, req }) => {
    const { cookie } = vault.lock(req);
    return { status: 204, headers: { 'set-cookie': cookie } };
  }),

  route('POST', '/api/vault/reset-pin', async ({ vault, req }) => {
    const dto = parseDto(VaultResetPinDto, await readJson(req));
    vault.resetPin(dto.recovery, dto.pin);
    return { status: 204 };
  }),

  route('POST', '/api/vault/check-recovery', async ({ vault, req }) => {
    const dto = parseDto(VaultCheckRecoveryDto, await readJson(req));
    return { json: { ok: vault.checkRecovery(dto.recovery) } };
  }),
];
