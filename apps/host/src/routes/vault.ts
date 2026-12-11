// 비밀 폴더 라우트.

import { API, VaultCheckRecoveryDto, VaultResetPinDto, VaultSetupDto, VaultUnlockDto } from '@bitten/contracts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';

export const vaultRoutes: Route[] = [
  route('GET', API.vault, ({ vault, req }) => ({ json: vault.status(req) })),

  route('POST', API.vaultSetup, async ({ vault, req }) => {
    const dto = parseDto(VaultSetupDto, await readJson(req));
    vault.setup(dto.pin, dto.recovery);
    return { status: 204 };
  }),

  route('POST', API.vaultUnlock, async ({ vault, req }) => {
    const dto = parseDto(VaultUnlockDto, await readJson(req));
    const { cookie } = vault.unlock(dto.pin);
    return { status: 204, headers: { 'set-cookie': cookie } };
  }),

  route('POST', API.vaultLock, ({ vault, req }) => {
    const { cookie } = vault.lock(req);
    return { status: 204, headers: { 'set-cookie': cookie } };
  }),

  route('POST', API.vaultResetPin, async ({ vault, req }) => {
    const dto = parseDto(VaultResetPinDto, await readJson(req));
    vault.resetPin(dto.recovery, dto.pin);
    return { status: 204 };
  }),

  route('POST', API.vaultCheckRecovery, async ({ vault, req }) => {
    const dto = parseDto(VaultCheckRecoveryDto, await readJson(req));
    return { json: { ok: vault.checkRecovery(dto.recovery) } };
  }),
];
