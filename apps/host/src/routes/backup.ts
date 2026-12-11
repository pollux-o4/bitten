import { AssetIdsDto, RestoreMode } from '@bitten/contracts';
import * as v from 'valibot';
import { createBackup, exportAssets, previewBackup, restoreBackup } from '../backup.ts';
import { type Route, readJson, route } from '../http/route.ts';

export const backupRoutes: Route[] = [
  route('POST', '/api/backup', async ({ deps, assets, vault, url, req }) => {
    const includeVault = url.searchParams.get('vault') === '1';
    const { bytes, filename } = await createBackup(
      { store: deps.store, assets, vault, spaceProbe: deps.spaceProbe, now: deps.now },
      { includeVault, req },
    );
    return {
      file: bytes,
      type: 'application/octet-stream',
      cache: 'no-store',
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    };
  }),

  route('POST', '/api/backup/preview', async ({ req }) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return { json: previewBackup(new Uint8Array(Buffer.concat(chunks))) };
  }),

  route('POST', '/api/backup/restore', async ({ deps, assets, vault, url, req }) => {
    const mode = v.parse(RestoreMode, url.searchParams.get('mode') ?? 'merge');
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const result = await restoreBackup(
      { store: deps.store, assets, vault, spaceProbe: deps.spaceProbe, now: deps.now },
      new Uint8Array(Buffer.concat(chunks)),
      mode,
    );
    return { json: result };
  }),

  route('POST', '/api/assets/export', async ({ deps, assets, vault, req }) => {
    const body = v.parse(AssetIdsDto, await readJson(req));
    const zipBytes = await exportAssets(
      { store: deps.store, assets, vault, spaceProbe: deps.spaceProbe },
      body.ids,
      req,
    );
    return {
      file: zipBytes,
      type: 'application/zip',
      cache: 'no-store',
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent('bitten-export.zip')}`,
    };
  }),
];
